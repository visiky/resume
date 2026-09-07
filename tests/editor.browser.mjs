import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });
const key = 'myresume:draft:v1';
const errors = [];
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('pageerror', error => errors.push(error.message));
page.on('dialog', dialog => dialog.accept());
const frames = () => page.evaluate(async () => {
  // dnd-kit briefly suppresses clicks after a pointer drop.
  for (let i = 0; i < 5; i++) await new Promise(resolve => requestAnimationFrame(resolve));
});
const config = async () => {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
  await page.waitForFunction(() => document.querySelector('.save-status')?.textContent !== '有未保存更改');
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)).data, key);
};
const resume = target => target.locator('.resume-content:not(.resume-measure)');
const field = label => resume(page).getByRole('textbox', { name: label, exact: true });
const edit = async (label, text, commit = 'Enter') => {
  await resume(page).getByRole('button', { name: `编辑${label}`, exact: true }).click();
  await field(label).fill(text);
  await field(label).press(commit);
};
const keyboardMove = async handle => {
  await handle.scrollIntoViewIfNeeded(); await handle.focus();
  await page.keyboard.press('Space'); await frames();
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => !!document.querySelector('.is-drop-target'));
  await frames();
  await page.keyboard.press('Space'); await frames();
};

try {
  await page.goto(base);
  await resume(page).first().waitFor();
  await edit('姓名', '测试用户');
  assert.equal((await config()).profile.name, '测试用户');
  await edit('姓名', '取消的姓名', 'Escape');
  assert.equal((await config()).profile.name, '测试用户');
  await resume(page).getByRole('button', { name: '编辑姓名', exact: true }).click();
  await field('姓名').fill('失焦保存');
  await page.locator('.brand-name').click();
  assert.equal((await config()).profile.name, '失焦保存');
  await resume(page).getByRole('button', { name: '编辑自我介绍', exact: true }).click();
  await field('自我介绍').fill('第一行');
  await field('自我介绍').press('End'); await field('自我介绍').press('Enter'); await field('自我介绍').pressSequentially('second line');
  assert.equal(await field('自我介绍').count(), 1);
  await page.locator('.brand-name').click();
  assert.equal((await config()).aboutme.aboutme_desc, '第一行\nsecond line');
  await resume(page).getByRole('button', { name: '编辑姓名', exact: true }).click();
  await field('姓名').fill('中文姓名');
  await field('姓名').dispatchEvent('keydown', { key: 'Enter', code: 'Enter', isComposing: true });
  assert.equal(await field('姓名').count(), 1);
  await field('姓名').press('Enter');
  await page.reload(); await resume(page).first().waitFor();
  assert.equal(await resume(page).locator('h1').innerText(), '中文姓名');
  await resume(page).locator('[data-section="skillList"]').click();
  assert.equal(await resume(page).locator('[data-section="skillList"] .inline-field.is-empty').count(), 0);
  assert.equal(await resume(page).locator('input[type="range"]').count(), 0);
  await resume(page).locator('[data-section="skillList"] .skill-entry').first().getByRole('button', { name: '设置掌握程度为 60%', exact: true }).click();
  assert.equal((await config()).skillList[0].skill_level, 60);
  const awardSection = resume(page).locator('[data-section="awardList"]');
  await awardSection.locator('.add-entry').click();
  const newAward = awardSection.locator('.resume-entry').last();
  await newAward.getByRole('button', { name: '编辑奖项内容', exact: true }).click();
  await newAward.locator('input.inline-input').fill('新增奖项');
  await newAward.getByRole('button', { name: '编辑获奖时间', exact: true }).click();
  await field('获奖时间').fill('每周一上午，每周二全天，每周三上午，每周四全天');
  await page.locator('.brand-name').click();
  const awardItems = (await config()).awardList;
  assert.equal(awardItems.at(-1).award_info, '新增奖项');
  assert.equal(awardItems.at(-1).award_time, '每周一上午，每周二全天，每周三上午，每周四全天');
  const awardHeadingHeights = await awardSection.locator('.entry-heading').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height));
  assert.equal(awardHeadingHeights.every(height => height < 30), true, 'long award times should stay on one compact row');
  console.log('PASS inline edit / Escape / blur / multiline / IME / reload');

  await keyboardMove(page.getByRole('button', { name: '拖动教育背景', exact: true }));
  assert.equal((await config()).sectionOrder[0], 'workList');
  await keyboardMove(resume(page).locator('[data-section="skillList"] .drag-handle').first());
  assert.equal((await config()).skillList[0].skill_name, 'React');
  const handles = resume(page).locator('[data-section="skillList"] .drag-handle');
  await handles.first().scrollIntoViewIfNeeded();
  await resume(page).locator('[data-section="skillList"] .entry-sortable').first().hover();
  const a = await handles.first().boundingBox(); const b = await handles.nth(1).boundingBox();
  await page.mouse.move(a.x + 10, a.y + 10); await page.mouse.down();
  await page.mouse.move(a.x + 10, a.y + 18, { steps: 3 }); await frames();
  await page.mouse.move(b.x + 10, b.y + 16, { steps: 12 }); await page.mouse.up(); await frames();
  assert.equal((await config()).skillList[0].skill_name, 'TypeScript / JavaScript');
  console.log('PASS section and entry keyboard sorting / pointer sorting');

  await page.getByRole('tab', { name: '内容', exact: true }).click();
  await page.getByRole('button', { name: '添加区块', exact: true }).click();
  await page.getByLabel('区块名称', { exact: true }).first().fill('研究成果');
  await page.getByRole('button', { name: '添加区块', exact: true }).last().click();
  const custom = (await config()).customSections[0].id;
  await edit('标题', '论文一');
  await resume(page).locator(`[data-section="${custom}"]`).getByRole('button', { name: '添加条目', exact: true }).click();
  assert.equal((await config()).customSections[0].items.length, 2);
  await page.getByRole('button', { name: '隐藏研究成果', exact: true }).click();
  assert.equal(await resume(page).locator(`[data-section="${custom}"]`).count(), 0);
  await page.getByRole('button', { name: '显示研究成果', exact: true }).click();
  assert.equal(await resume(page).locator(`[data-section="${custom}"]`).count(), 1);
  await resume(page).locator(`[data-section="${custom}"]`).getByRole('button', { name: '删除条目', exact: true }).last().click();
  assert.equal((await config()).customSections[0].items.length, 1);
  await page.getByRole('button', { name: '添加区块', exact: true }).click();
  await page.locator('#new-section-title').fill('兴趣方向'); await page.locator('#new-section-type').selectOption('text');
  await page.getByRole('button', { name: '添加区块', exact: true }).last().click();
  const textId = (await config()).customSections[1].id;
  await resume(page).locator(`[data-section="${textId}"]`).getByRole('button', { name: '编辑内容', exact: true }).click();
  await field('内容').fill('图形学与可视化'); await page.locator('.brand-name').click();
  assert.equal(await resume(page).locator(`[data-section="${textId}"]`).getByRole('button', { name: '添加条目', exact: true }).count(), 0);
  await page.getByRole('button', { name: '删除兴趣方向', exact: true }).click();
  assert.equal((await config()).customSections.length, 1);
  console.log('PASS custom list / text section / show-hide / delete');

  await page.getByRole('tab', { name: '外观', exact: true }).click();
  await page.getByLabel('主题色', { exact: true }).fill('#16766b');
  assert.equal((await config()).theme.color, '#16766b');
  const avatarSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><rect width="100%" height="100%" fill="#2f5785"/><!-- ${'x'.repeat(10_000)} --></svg>`;
  await page.locator('input[type=file][accept="image/*"]').setInputFiles({ name: 'avatar.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(avatarSvg) });
  await page.waitForFunction(() => document.querySelector('.resume-avatar')?.naturalWidth > 0);
  const savedAvatar = (await config()).avatar;
  assert.equal(savedAvatar.hidden, false);
  assert.equal(savedAvatar.src.startsWith('data:image/jpeg;base64,'), true);
  assert.ok(savedAvatar.src.length <= 4_000, 'local avatar stays small enough for a share link');
  const avatarShareUrl = await page.evaluate(async key => {
    const share = await import('/src/lib/share.ts');
    return share.buildShareUrl(JSON.stringify(JSON.parse(localStorage.getItem(key)).data));
  }, key);
  assert.ok(avatarShareUrl.length <= 8_000, 'compressed local avatar can be shared');
  await page.getByRole('button', { name: '清除头像', exact: true }).click();
  assert.equal(await page.locator('.resume-avatar').count(), 0);
  await page.getByRole('tab', { name: '内容', exact: true }).click();
  console.log('PASS theme / avatar upload and removal');

  await page.getByRole('button', { name: '预览', exact: true }).click();
  assert.equal(await page.locator('.editor-sidebar').count(), 0);
  assert.equal(await resume(page).locator('.inline-field').count(), 0);
  assert.equal(await resume(page).locator('.drag-handle').count(), 0);
  await page.getByRole('button', { name: '编辑', exact: true }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 JSON', exact: true }).click();
  const download = await downloadPromise;
  const { readFile } = await import('node:fs/promises');
  const payload = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(payload.customSections[0].items[0].title, '论文一');
  const beforeImport = await config();
  await page.locator('input[type=file][accept=".json,application/json"]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"profile":[]}') });
  await page.getByText('配置文件无效，当前简历未更改', { exact: true }).waitFor();
  assert.deepEqual(await config(), beforeImport);
  await page.locator('input[type=file][accept=".json,application/json"]').setInputFiles({ name: 'future.json', mimeType: 'application/json', buffer: Buffer.from('{"schemaVersion":2,"profile":{"name":"未来版本"},"futureField":true}') });
  await page.getByText('配置版本过新，请升级应用后再导入', { exact: true }).waitFor();
  assert.deepEqual(await config(), beforeImport);
  await page.locator('input[type=file][accept=".json,application/json"]').setInputFiles({ name: 'resume.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(payload)) });
  await page.getByText('已导入简历', { exact: true }).waitFor();
  assert.equal((await config()).customSections[0].items[0].title, '论文一');
  console.log('PASS preview / JSON download / invalid import / round-trip');

  const sharedPayload = { ...payload, profile: { name: '分享用户' } };
  await page.evaluate(() => window.history.replaceState({}, '', `${window.location.pathname}?token=secret&branch=private#local-note`));
  const shareUrl = await page.evaluate(async payload => {
    const { buildShareUrl } = await import('/src/lib/share.ts');
    return buildShareUrl(JSON.stringify(payload));
  }, sharedPayload);
  const parsedShare = new URL(shareUrl);
  assert.deepEqual([...parsedShare.searchParams.keys()], []);
  const shareFragment = new URLSearchParams(parsedShare.hash.slice(1));
  assert.equal(shareFragment.get('mode'), 'read');
  assert.ok(shareFragment.get('data'));
  const sharePolicy = await page.evaluate(async () => {
    const share = await import('/src/lib/share.ts');
    let avatarError = '';
    let lengthError = '';
    try { share.validateSharePayload(JSON.stringify({ avatar: { src: `data:image/png;base64,${'A'.repeat(70_000)}` } })); }
    catch (error) { avatarError = error.constructor.name; }
    try { share.createShareUrl('A'.repeat(8_000)); }
    catch (error) { lengthError = error.constructor.name; }
    return { avatarError, lengthError };
  });
  assert.deepEqual(sharePolicy, { avatarError: 'ShareAvatarTooLargeError', lengthError: 'SharePayloadTooLargeError' });
  const localBeforeShare = await config();
  await page.goto(shareUrl); await resume(page).first().waitFor();
  assert.equal(await resume(page).locator('h1').innerText(), '分享用户');
  assert.deepEqual(await config(), localBeforeShare);
  await page.getByRole('button', { name: '编辑', exact: true }).click();
  await edit('姓名', '分享副本');
  assert.equal(new URL(page.url()).searchParams.has('data'), false);
  assert.equal(new URL(page.url()).hash.includes('data='), false);
  await page.reload(); await resume(page).first().waitFor();
  assert.equal(await resume(page).locator('h1').innerText(), '分享副本');
  console.log('PASS share URL / local draft isolation / editable share copy');

  await mkdir('.cache/editor-qa', { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: '.cache/editor-qa/desktop.png', fullPage: true });
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('.app-header').isVisible(), false);
  assert.equal(await page.locator('.editor-sidebar').isVisible(), false);
  assert.equal(await page.locator('.drag-handle').first().isVisible(), false);
  const skillStarButtons = resume(page).locator('.skill-star-button');
  assert.ok(await skillStarButtons.count() > 0, 'editor renders skill rating controls');
  assert.equal(await skillStarButtons.evaluateAll(nodes => nodes.every(node => getComputedStyle(node).display !== 'none')),
    true, 'skill ratings remain visible when printing from the editor');
  assert.equal(await resume(page).locator('.is-empty').count() === 0 || !(await resume(page).locator('.is-empty').first().isVisible()), true);
  await page.emulateMedia({ media: 'screen' });
  await resume(page).getByRole('button', { name: '编辑姓名', exact: true }).click();
  await field('姓名').fill('打印前自动提交');
  await page.emulateMedia({ media: null });
  await page.pdf({ path: '.cache/editor-qa/resume.pdf', preferCSSPageSize: true });
  assert.equal((await config()).profile.name, '打印前自动提交');
  await page.emulateMedia({ media: 'screen' });
  for (const width of [1280, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 }); await frames();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `overflow at ${width}`);
    const overflowingText = await resume(page).locator('.resume-field').evaluateAll(nodes => nodes.filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.textContent));
    assert.deepEqual(overflowingText, [], `text overflow at ${width}`);
    if (width < 768) assert.ok(await resume(page).locator('.inline-field').count() > 0, `mobile editing at ${width}`);
    await page.screenshot({ path: `.cache/editor-qa/width-${width}.png`, fullPage: true });
  }
  console.log('PASS print control isolation / PDF / responsive widths 320-1440');

  const corrupt = await browser.newContext();
  await corrupt.addInitScript(key => localStorage.setItem(key, '{broken'), key);
  const corruptPage = await corrupt.newPage(); await corruptPage.goto(base); await resume(corruptPage).first().waitFor();
  assert.equal(await resume(corruptPage).locator('h1').innerText(), '姓名');
  assert.equal(await corruptPage.evaluate(key => localStorage.getItem(key), key), '{broken');
  await corrupt.close();
  const blocked = await browser.newContext();
  await blocked.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('quota', 'QuotaExceededError'); }; });
  const blockedPage = await blocked.newPage(); await blockedPage.goto(base); await resume(blockedPage).first().waitFor();
  await blockedPage.getByRole('button', { name: '编辑姓名', exact: true }).click();
  await resume(blockedPage).locator('input').first().fill('无法保存'); await resume(blockedPage).locator('input').first().press('Enter');
  await blockedPage.getByText('保存失败，请导出 JSON', { exact: true }).waitFor();
  await blocked.close();

  const recovering = await browser.newContext();
  await recovering.addInitScript(key => {
    const setItem = Storage.prototype.setItem;
    let failures = 1;
    Storage.prototype.setItem = function (name, value) {
      if (name === key && failures-- > 0) throw new DOMException('temporary', 'QuotaExceededError');
      return setItem.call(this, name, value);
    };
  }, key);
  const recoveryPage = await recovering.newPage(); await recoveryPage.goto(base); await resume(recoveryPage).first().waitFor();
  await recoveryPage.getByRole('button', { name: '编辑姓名', exact: true }).click();
  const recoveryName = resume(recoveryPage).getByRole('textbox', { name: '姓名', exact: true });
  await recoveryName.fill('恢复后保存'); await recoveryName.press('Enter');
  await recoveryPage.getByText('保存失败，请导出 JSON', { exact: true }).waitFor();
  await recoveryPage.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  assert.equal(await recoveryPage.evaluate(key => JSON.parse(localStorage.getItem(key)).data.profile.name, key), '恢复后保存');
  await recovering.close();
  console.log('PASS temporary draft save failure recovers on pagehide');

  const multiTab = await browser.newContext();
  const primaryTab = await multiTab.newPage();
  const secondaryTab = await multiTab.newPage();
  await secondaryTab.addInitScript(key => {
    const setItem = Storage.prototype.setItem;
    window.__allowDraftWrite = false;
    Storage.prototype.setItem = function (name, value) {
      if (name === key && !window.__allowDraftWrite) throw new DOMException('temporary', 'QuotaExceededError');
      return setItem.call(this, name, value);
    };
  }, key);
  await primaryTab.goto(base); await secondaryTab.goto(base);
  const secondaryResume = resume(secondaryTab);
  await secondaryResume.getByRole('button', { name: '编辑姓名', exact: true }).click();
  const secondaryName = secondaryResume.getByRole('textbox', { name: '姓名', exact: true });
  await secondaryName.fill('第二个标签页'); await secondaryName.press('Enter');
  await secondaryTab.getByText('保存失败，请导出 JSON', { exact: true }).waitFor();
  const primaryResume = resume(primaryTab);
  await primaryResume.getByRole('button', { name: '编辑姓名', exact: true }).click();
  const primaryName = primaryResume.getByRole('textbox', { name: '姓名', exact: true });
  await primaryName.fill('第一个标签页'); await primaryName.press('Enter');
  await primaryTab.getByText('已自动保存', { exact: true }).waitFor();
  await secondaryTab.getByText('草稿冲突：另一标签页已有更新，请导出当前内容或刷新', { exact: true }).waitFor({ timeout: 3_000 });
  await secondaryTab.evaluate(() => {
    window.__allowDraftWrite = true;
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
  });
  assert.equal(await primaryTab.evaluate(key => JSON.parse(localStorage.getItem(key)).data.profile.name, key), '第一个标签页');
  await multiTab.close();
  console.log('PASS draft conflict pauses the stale tab');

  const multipage = await browser.newContext({ viewport: { width: 1440, height: 3000 } });
  const jobs = Array.from({ length: 18 }, (_, index) => ({ id: `job-${index}`, company_name: `公司 ${index}`, department_name: '研发部', work_time: ['2020', '至今'], work_desc: '负责业务开发、测试与持续交付，完成关键指标优化。' }));
  await multipage.addInitScript(({ key, data }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ version: 1, data }));
  }, { key, data: { profile: { name: '跨页排序' }, template: 'template2', workExpList: jobs, sectionOrder: ['workExpList'] } });
  const multipagePage = await multipage.newPage();
  await multipagePage.goto(`${base}/?mode=edit`);
  await multipagePage.locator('.resume-pages').waitFor();
  const sectionSegments = multipagePage.locator('.resume-page [data-section="workExpList"]');
  const segmentCounts = await sectionSegments.evaluateAll(nodes => nodes.map(node => node.querySelectorAll('.entry-sortable').length));
  assert.deepEqual(segmentCounts, [15, 3]);
  await multipagePage.setViewportSize({ width: 768, height: 3000 });
  await multipagePage.waitForFunction(() => {
    const pages = [...document.querySelectorAll('.resume-page')];
    return pages.length > 0 && pages.every(page => getComputedStyle(page).overflow !== 'hidden'
      || page.scrollHeight <= page.clientHeight + 1);
  }, undefined, { timeout: 3_000 });
  await multipagePage.setViewportSize({ width: 1440, height: 3000 });
  await multipagePage.waitForFunction(() => [...document.querySelectorAll('.resume-page [data-section="workExpList"]')]
    .map(section => section.querySelectorAll('.entry-sortable').length).join(',') === '15,3', undefined, { timeout: 3_000 });
  const boundaryHandle = sectionSegments.first().locator('.entry-sortable > .drag-handle').last();
  await boundaryHandle.focus(); await multipagePage.keyboard.press('Space'); await multipagePage.keyboard.press('ArrowDown');
  await multipagePage.waitForFunction(() => document.querySelector('.is-drop-target')?.getAttribute('data-sortable-id') === 'job-15');
  await multipagePage.keyboard.press('Space');
  await multipagePage.getByText('已自动保存', { exact: true }).waitFor();
  let jobOrder = await multipagePage.evaluate(key => JSON.parse(localStorage.getItem(key)).data.workExpList.map(item => item.id), key);
  assert.deepEqual(jobOrder.slice(13, 17), ['job-13', 'job-15', 'job-14', 'job-16']);

  const sourceEntry = multipagePage.locator('[data-sortable-id="job-14"]');
  const targetEntry = multipagePage.locator('[data-sortable-id="job-15"]');
  await sourceEntry.hover();
  const sourceBox = await sourceEntry.locator(':scope > .drag-handle').boundingBox();
  const targetBox = await targetEntry.boundingBox();
  await multipagePage.mouse.move(sourceBox.x + 8, sourceBox.y + 8); await multipagePage.mouse.down();
  await multipagePage.mouse.move(sourceBox.x + 8, sourceBox.y, { steps: 3 });
  await multipagePage.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2, { steps: 15 });
  await multipagePage.mouse.up();
  await multipagePage.getByText('已自动保存', { exact: true }).waitFor();
  jobOrder = await multipagePage.evaluate(key => JSON.parse(localStorage.getItem(key)).data.workExpList.map(item => item.id), key);
  assert.deepEqual(jobOrder.slice(13, 17), ['job-13', 'job-14', 'job-15', 'job-16']);

  const longText = Array.from({ length: 90 }, (_, index) => `${index + 1}. LINE-${String(index + 1).padStart(2, '0')} 负责关键业务模块开发并持续优化交付质量。`).join('\n');
  await multipagePage.evaluate(({ key, data }) => localStorage.setItem(key, JSON.stringify({ version: 1, data })), { key, data: { profile: { name: '分页测试' }, template: 'template2', workExpList: [{ id: 'long-job', company_name: '超长经历', department_name: '研发部', work_time: ['2020', '至今'], work_desc: longText }] } });
  await multipagePage.goto(`${base}/?mode=read`); await multipagePage.locator('.resume-pages').waitFor();
  const pageMetrics = await multipagePage.locator('.resume-page').evaluateAll(nodes => nodes.map(node => ({ clientHeight: node.clientHeight, scrollHeight: node.scrollHeight, overflow: getComputedStyle(node).overflow, oversized: node.classList.contains('is-oversized') })));
  assert.equal(pageMetrics.some(metric => metric.oversized), true);
  assert.equal(pageMetrics.every(metric => metric.overflow !== 'hidden' || metric.scrollHeight <= metric.clientHeight + 1), true);
  assert.ok((await multipagePage.locator('.resume-content:not(.resume-measure)').allInnerTexts()).join('\n').includes('LINE-90'));
  await multipagePage.pdf({ path: '.cache/editor-qa/oversized-entry.pdf', preferCSSPageSize: true });
  await multipage.close();
  console.log('PASS cross-page keyboard/pointer sorting / oversized entry visibility');

  const emptySection = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await emptySection.addInitScript(({ key, data }) => localStorage.setItem(key, JSON.stringify({ version: 1, data })), {
    key,
    data: { profile: { name: '空区块测试' }, template: 'template2', workList: [], sectionOrder: ['workList'] },
  });
  const emptySectionPage = await emptySection.newPage();
  await emptySectionPage.goto(`${base}/?mode=edit`); await emptySectionPage.locator('.resume-pages').waitFor();
  await emptySectionPage.getByRole('tab', { name: '内容', exact: true }).click();
  await emptySectionPage.getByRole('button', { name: '个人作品', exact: true }).click();
  await emptySectionPage.locator('.resume-page [data-section="workList"]').waitFor({ timeout: 3_000 });
  await emptySection.close();
  console.log('PASS pagination refresh after resize / empty section selection');

  const autosave = await browser.newContext();
  await autosave.addInitScript(key => {
    const setItem = Storage.prototype.setItem;
    window.__draftWriteCount = 0;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) window.__draftWriteCount += 1;
      return setItem.call(this, name, value);
    };
  }, key);
  const autosavePage = await autosave.newPage(); await autosavePage.goto(base);
  const autosaveResume = resume(autosavePage); await autosaveResume.first().waitFor();
  await autosaveResume.getByRole('button', { name: '编辑姓名', exact: true }).click();
  const autosaveField = autosaveResume.getByRole('textbox', { name: '姓名', exact: true });
  await autosaveField.fill(''); await autosaveField.pressSequentially('连续输入测试', { delay: 20 }); await autosaveField.press('Enter');
  await autosavePage.getByText('已自动保存', { exact: true }).waitFor();
  assert.equal(await autosavePage.evaluate(() => window.__draftWriteCount), 1);
  await autosaveResume.getByRole('button', { name: '编辑姓名', exact: true }).click();
  await autosaveResume.getByRole('textbox', { name: '姓名', exact: true }).fill('pagehide 刷新');
  await autosavePage.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  assert.equal(await autosavePage.evaluate(key => JSON.parse(localStorage.getItem(key)).data.profile.name, key), 'pagehide 刷新');
  assert.equal(await autosavePage.evaluate(() => window.__draftWriteCount), 2);
  await autosave.close();
  console.log('PASS debounced autosave / pagehide flush');

  assert.deepEqual(errors, []);
  console.log('PASS corrupt draft recovery / quota warning / no browser errors');

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const mobilePage = await mobile.newPage(); await mobilePage.goto(base);
  const mobileResume = resume(mobilePage); await mobileResume.first().waitFor();
  await mobileResume.getByRole('button', { name: '编辑姓名', exact: true }).click();
  const mobileName = mobileResume.getByRole('textbox', { name: '姓名', exact: true });
  await mobileName.fill('移动端用户'); await mobileName.press('Enter');
  await mobilePage.waitForFunction(key => {
    const draft = localStorage.getItem(key);
    return draft && JSON.parse(draft).data.profile.name === '移动端用户';
  }, key);
  assert.equal(await mobilePage.evaluate(key => JSON.parse(localStorage.getItem(key)).data.profile.name, key), '移动端用户');
  const mobileDownload = mobilePage.waitForEvent('download');
  await mobilePage.getByRole('button', { name: '导出 JSON', exact: true }).click();
  assert.equal((await mobileDownload).suggestedFilename(), 'resume.json');
  await mobilePage.setViewportSize({ width: 320, height: 844 });
  assert.equal(await mobilePage.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await mobile.close();
  console.log('PASS mobile edit / backup / narrow layout');
} finally {
  await browser.close();
}
