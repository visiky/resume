import { resolveTemplate } from '@/data/templates';
import type { ResumeProps } from './resume-document';
import { Template1 } from './Template1';
import { Template2 } from './Template2';
import { Template3 } from './Template3';

export function Resume(props: ResumeProps) {
  switch (resolveTemplate(props.value.template)) {
    case 'template1': return <Template1 {...props} />;
    case 'template2': return <Template2 {...props} />;
    default: return <Template3 {...props} />;
  }
}
