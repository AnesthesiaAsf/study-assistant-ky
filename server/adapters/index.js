import { search as biliSearch } from './bilibili.js';
import { search as ghSearch } from './github.js';
import { search as kbSearch } from './knowledge.js';
import { search as cnkiSearch } from './cnki.js';

// 统一检索：按来源分派，返回 [{...resource}]。source 支持 bilibili/github/knowledge。
export async function searchBySource(source, query, opts, store) {
  switch (source) {
    case 'bilibili': return biliSearch(query, opts.bilibili || {});
    case 'github': return ghSearch(query, opts.github || {});
    case 'knowledge': return kbSearch(query, store);
    case 'cnki': return cnkiSearch(query, opts.cnki || {});
    default: return [];
  }
}

export const SOURCES = [
  { id: 'bilibili', label: 'B站视频', needLogin: false, loginHint: '' },
  { id: 'github', label: 'GitHub', needLogin: false, loginHint: '可选：填 GitHub Token 提升限额' },
  { id: 'cnki', label: '知网论文', needLogin: true, loginHint: '详情/全文需登录知网或机构授权' },
  { id: 'knowledge', label: '自定义知识库', needLogin: false, loginHint: '在"知识库"页粘贴链接或上传文件' }
];
