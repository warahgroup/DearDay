/** Ready-made page layouts. Each is plain headings and lists the person writes into. */
export interface PageTemplate { id: string; name: string; title: string; html: string }

const h = (t: string) => `<h3>${t}</h3>`;
const list = (n: number, ordered = false) => (ordered ? `<ol>${'<li><p></p></li>'.repeat(n)}</ol>` : `<ul>${'<li><p></p></li>'.repeat(n)}</ul>`);

export const PAGE_TEMPLATES: PageTemplate[] = [
  { id: 'reflection', name: 'Daily reflection', title: '', html: `${h('Today in one line')}<p></p>${h('The best part')}<p></p>${h('What was hard')}<p></p>${h('Tomorrow I want to')}<p></p>` },
  { id: 'gratitude', name: 'Three good things', title: 'Three good things', html: `${h('I am grateful for')}${list(3, true)}${h('Someone who made today better')}<p></p>` },
  { id: 'travel', name: 'Travel day', title: '', html: `${h('Where I am')}<p></p>${h('What I saw')}<ul><li><p></p></li></ul>${h('What I ate')}<p></p>${h('A moment to remember')}<p></p>` },
  { id: 'dream', name: 'Dream log', title: 'Last night’s dream', html: `${h('What happened')}<p></p>${h('Who was there')}<p></p>${h('How it felt when I woke')}<p></p>` },
  { id: 'week', name: 'Week in review', title: 'My week', html: `${h('Wins, big and small')}${list(3)}${h('What I learned')}<p></p>${h('Next week I will focus on')}<p></p>` },
];

/** Plain text of a template, so a page started from one but left empty still counts as blank. */
export const templateText = (t: PageTemplate) => t.html.replace(/<\/(h3|p|li)>/g, '\n').replace(/<[^>]+>/g, '').replace(/\n+/g, '\n').trim();
