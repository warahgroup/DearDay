import { ArrowLeft, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { confirm, toast } from '@/app/ui';
import { Empty, IconButton, Menu, MenuItem, Skeletons } from '@/components/ui';
import { useOne } from '@/db/hooks';
import { patch, remove, restore } from '@/db/repo';
import { art } from '@/lib/artwork';
import { RenameSheet } from '@/features/diary/Attachments';
import { BackgroundMenu, CanvasBoard } from './CanvasBoard';
import { MindMap } from './MindMap';

export function BoardPage() {
  const { id } = useParams();
  const board = useOne('boards', id);
  const [renaming, setRenaming] = useState(false);
  const go = useNavigate();
  if (board === undefined) return <div className="p-6"><Skeletons /></div>;
  if (!board) return <Empty picture={art('stems/wheat')} title="This board is gone" action={<Link to="/create" className="btn btn-solid">Back to Create</Link>}>It may have been deleted on another device.</Empty>;
  const drop = async () => {
    if (!(await confirm({ title: `Delete “${board.title}”?`, confirm: 'Delete', danger: true }))) return;
    await remove('boards', board.id);
    toast('Deleted.', { action: { label: 'Undo', run: () => void restore('boards', board.id) } });
    void go('/create');
  };
  return (
    <div className="flex h-[calc(100dvh-var(--nav-h)-var(--strip-h,0px))] flex-col lg:h-[calc(100dvh-46px-var(--strip-h,0px))]">
      <header className="relative z-20 flex shrink-0 items-center gap-1 border-b border-border px-2 py-1.5 sm:px-4">
        <IconButton label="Back to Create" onClick={() => go('/create')}><ArrowLeft size={20} /></IconButton>
        <h1 className="min-w-0 flex-1 truncate text-[1.5rem] text-primary-ink"><button type="button" className="max-w-full truncate" title="Rename" onClick={() => setRenaming(true)}>{board.title}</button></h1>
        <BackgroundMenu board={board} />
        <Menu trigger={(p) => <IconButton label="Board options" {...p}><MoreHorizontal size={20} /></IconButton>}>
          {(close) => <><MenuItem icon={<Pencil size={17} />} onClick={() => { close(); setRenaming(true); }}>Rename</MenuItem><MenuItem danger icon={<Trash2 size={17} />} onClick={() => { close(); void drop(); }}>Delete board</MenuItem></>}
        </Menu>
      </header>
      {board.kind === 'mindmap' ? <MindMap key={board.id} board={board} /> : <CanvasBoard key={board.id} board={board} />}
      {renaming && <RenameSheet title="Rename board" value={board.title} onClose={() => setRenaming(false)} onSave={(title) => title && patch('boards', board.id, { title })} />}
    </div>
  );
}
