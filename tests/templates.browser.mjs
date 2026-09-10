import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { readPdfInfo, readPdfLinks, readPdfText } from './pdf-utils.mjs';

const base = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const key = 'myresume:draft:v1';
const templateNames = ['经典双栏', '简约单栏', '色带单栏'];
const sample = {
  profile: { name: '陈亦然', positionTitle: '前端开发工程师', mobile: '138 0000 0000', email: 'yiran@example.com', workExpYear: '5 年', workPlace: '上海 / 杭州', github: 'https://github.com/example' },
  aboutme: { aboutme_desc: '专注于 Web 应用与交互体验。擅长将复杂业务转化为清晰、可靠的产品，关注可访问性、性能与工程质量。' },
  educationList: [{ school: '某某大学', major: '软件工程', academic_degree: '本科', edu_time: ['2016.09', '2020.06'] }],
  workExpList: [
    { company_name: '某某科技有限公司', department_name: '产品研发部', work_time: ['2022.07', '至今'], work_desc: '负责企业协作产品的前端架构与核心模块开发，支持多个业务团队共同交付。\n建立组件库与自动化测试流程，统一产品交互规范，提升跨团队协作效率。' },
    { company_name: '某某网络有限公司', department_name: '技术部', work_time: ['2020.07', '2022.06'], work_desc: '参与数据分析平台的设计与实现，负责可视化报表与复杂表单开发。\n持续优化页面加载和长列表渲染，改善低性能设备上的使用体验。' },
  ],
  projectList: [
    { project_name: '企业协作工作台', project_role: '前端负责人', project_time: '2023.03 ~ 2024.12', project_desc: '面向企业团队的任务协作与知识管理产品，整合项目进度、文档与数据报表。', project_content: '负责 React / TypeScript 技术方案，设计模块化权限与路由架构。\n沉淀通用组件和表单方案，建立关键用户流程的端到端测试。' },
    { project_name: '数据可视化平台', project_role: '核心开发', project_time: '2021.04 ~ 2022.05', project_desc: '支持多维数据查询、分析与报表展示，为业务决策提供直观的数据视图。', project_content: '实现图表联动、虚拟列表和异步数据缓存，优化高频查询体验。' },
  ],
  skillList: [
    { skill_name: '', skill_level: 90, skill_desc: '语言能力：大学英语六级（CET-6，541分），具备良好的英文文献阅读与信息检索能力' },
    { skill_name: 'TypeScript / React', skill_level: 80, skill_desc: '组件设计、状态管理与复杂业务开发' },
    { skill_name: 'CSS / 交互设计', skill_level: 80, skill_desc: '响应式布局、设计系统与可访问性' },
    { skill_name: '前端工程化', skill_level: 80, skill_desc: 'Vite、自动化测试与持续集成' },
  ],
  awardList: [{ award_info: '优秀毕业生', award_time: '2020' }],
  theme: { color: '#2f5785', tagColor: '#87a968' },
};

try {
  await mkdir('.cache/templates-qa', { recursive: true });
  if (process.env.UPDATE_TEMPLATE_PREVIEWS) await mkdir('public/templates', { recursive: true });
  await page.goto(base);
  for (let index = 0; index < 3; index++) {
    const template = `template${index + 1}`;
    await page.goto(base);
    await page.evaluate(({ key, sample, template }) => localStorage.setItem(key, JSON.stringify({ version: 1, data: { ...sample, template } })), { key, sample, template });
    await page.goto(`${base}/?mode=read`);
    const documents = page.locator(`[data-template="${template}"]:not(.resume-measure)`);
    await documents.first().waitFor();
    const document = documents.first();
    assert.equal(await document.getByText('陈亦然', { exact: true }).count(), 1);
    const sectionIds = await documents.locator('[data-section]').evaluateAll(nodes => [...new Set(nodes.map(node => node.getAttribute('data-section')))]);
    assert.equal(sectionIds.length, 6);
    const pageBox = await document.boundingBox();
    assert.ok(Math.abs(pageBox.width / pageBox.height - 210 / 297) < 0.02, `${template} uses an A4 page size`);
    const overflow = await documents.locator('.resume-field').evaluateAll(nodes => nodes.filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.textContent));
    assert.deepEqual(overflow, [], `${template} desktop text overflow`);
    const skillRows = documents.locator('[data-section="skillList"] .skill-entry');
    const starEdges = await skillRows.locator('.skill-stars').evaluateAll(nodes => nodes.map(node => Math.round(node.getBoundingClientRect().right)));
    assert.equal(new Set(starEdges).size, 1, `${template} skill ratings align on the right`);
    const skillBoxes = await skillRows.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
    for (let skillIndex = 1; skillIndex < skillBoxes.length; skillIndex++) {
      assert.ok(skillBoxes[skillIndex].top - skillBoxes[skillIndex - 1].bottom <= 6, `${template} skill spacing is compact`);
    }
    const legacySkill = skillRows.first();
    assert.equal(await legacySkill.locator('.skill-copy').count(), 1, `${template} uses legacy skill description as the primary line`);
    assert.equal(await legacySkill.locator('.entry-description').count(), 0, `${template} does not add a second legacy skill row`);
    const namedSkill = skillRows.nth(1);
    assert.equal(await namedSkill.getByText('TypeScript / React', { exact: true }).count(), 1,
      `${template} keeps the skill name when it also has a description`);
    assert.equal(await namedSkill.getByText('组件设计、状态管理与复杂业务开发', { exact: true }).count(), 1,
      `${template} keeps the skill description when it also has a name`);
    if (index === 0) {
      const left = await page.locator('[data-column="sidebar"]').boundingBox();
      const right = await page.locator('[data-column="main"]').boundingBox();
      assert.ok(right.x >= left.x + left.width - 1);
      assert.equal(Math.round(left.y), Math.round(right.y));
    }
    const preview = await page.locator('.resume-pages').count() ? page.locator('.resume-pages') : document;
    await preview.screenshot({ path: `.cache/templates-qa/${template}.png` });
    if (process.env.UPDATE_TEMPLATE_PREVIEWS) await preview.screenshot({ path: `public/templates/${template}.png` });
    const pdfPath = `.cache/templates-qa/${template}.pdf`;
    await page.pdf({ path: pdfPath, preferCSSPageSize: true });
    const pdfText = await readPdfText(pdfPath);
    const normalizedPdfText = pdfText.replace(/\s+/gu, '').trim();
    for (const expected of [
      '陈亦然', '某某大学', 'TypeScript / React', '组件设计、状态管理与复杂业务开发',
      '某某科技有限公司', '企业协作工作台', '优秀毕业生',
    ]) {
      assert.ok(normalizedPdfText.includes(expected.replace(/\s+/gu, '')), `${template} PDF keeps ${expected}`);
    }
    assert.equal(pdfText.includes('编辑姓名'), false, `${template} PDF excludes editor controls`);
    const pdfLinks = await readPdfLinks(pdfPath);
    assert.deepEqual(new Set(pdfLinks), new Set([
      'tel:138 0000 0000',
      'mailto:yiran%40example.com',
      'https://github.com/example',
    ]), `${template} PDF keeps profile link annotations`);
    const pdfInfo = await readPdfInfo(pdfPath);
    assert.ok(pdfInfo.pages >= 1 && pdfInfo.pages <= 4, `${template} PDF page count is bounded`);
    assert.ok(Math.abs(pdfInfo.width / pdfInfo.height - 210 / 297) < 0.01, `${template} PDF uses A4 pages`);

    await page.getByRole('button', { name: '编辑', exact: true }).click();
    await page.mouse.move(1, 1);
    assert.equal(await page.locator('.resume-section.is-selected').count(), 0);
    assert.equal(await documents.locator('.is-empty').count(), 0);
    assert.equal(await documents.locator('.drag-handle').first().evaluate(el => getComputedStyle(el).opacity), '0');
    assert.equal(await documents.locator('input[type="range"]').count(), 0);
    await skillRows.first().getByRole('button', { name: '设置掌握程度为 80%', exact: true }).click();
    await page.getByText('已自动保存', { exact: true }).waitFor();
    const savedLevel = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).data.skillList[0].skill_level, key);
    assert.equal(savedLevel, 80);
    await documents.locator('[data-section="educationList"]').first().hover();
    assert.equal(await page.getByRole('button', { name: '拖动教育背景', exact: true }).evaluate(el => getComputedStyle(el).opacity), '1');
    await legacySkill.getByRole('button', { name: '编辑技能描述', exact: true }).click();
    const skillEditor = legacySkill.getByRole('textbox', { name: '技能描述', exact: true });
    assert.equal(await skillEditor.getAttribute('rows'), '1');
    if (index > 0) assert.ok((await legacySkill.boundingBox()).height < 50, `${template} compact skill editor stays compact`);
    await skillEditor.press('Escape');
    await page.locator('.resume-content:not(.resume-measure)').getByRole('button', { name: '编辑学校', exact: true }).click();
    await page.locator('.resume-content:not(.resume-measure)').getByRole('textbox', { name: '学校', exact: true }).fill('模板编辑测试');
    await page.locator('.resume-content:not(.resume-measure)').getByRole('textbox', { name: '学校', exact: true }).press('Enter');
    await page.getByRole('tab', { name: '模板', exact: true }).click();
    await page.getByRole('button', { name: `使用${templateNames[(index + 1) % 3]}`, exact: true }).click();
    await page.getByText('已自动保存', { exact: true }).waitFor();
    assert.ok((await page.locator('.resume-content:not(.resume-measure)').allInnerTexts()).join('\n').includes('模板编辑测试'));
    await page.reload(); await page.locator('.resume-content:not(.resume-measure)').first().waitFor();
    assert.equal(await page.locator('.resume-content:not(.resume-measure)').first().getAttribute('data-template'), `template${(index + 1) % 3 + 1}`);
    await page.getByRole('tab', { name: '模板', exact: true }).click();
    await page.getByRole('button', { name: `使用${templateNames[index]}`, exact: true }).click();
    if (index === 0) {
      await page.getByRole('tab', { name: '内容', exact: true }).click();
      await page.locator('.section-nav-label').filter({ hasText: '教育背景' }).click();
      await page.getByLabel('所在栏', { exact: true }).selectOption('main');
      assert.equal(await page.locator('[data-column="main"] [data-section="educationList"]').count(), 1);
    }
    await page.getByRole('button', { name: '预览', exact: true }).click();
    for (const width of [1280, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      const overflowing = await documents.locator('.resume-field').evaluateAll(nodes => nodes.filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.textContent));
      assert.deepEqual(overflowing, [], `${template} overflow at ${width}`);
      await page.screenshot({ path: `.cache/templates-qa/${template}-${width}.png`, fullPage: true });
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    console.log(`PASS ${template}: layout / edit / switch / reload / print / responsive`);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
