import type { ReactNode } from 'react';
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';

function Sortable({ id, children, label, kind }: { id: string; children: ReactNode; label: string; kind: string }) {
  const { setNodeRef, setActivatorNodeRef, transform, transition, attributes, listeners, isDragging, isOver } = useSortable({ id });
  return <div ref={setNodeRef} data-sortable-id={id}
    style={{ transform: CSS.Transform.toString(transform), transition }}
    className={`sortable ${kind} ${isDragging ? 'is-dragging' : ''} ${isOver && !isDragging ? 'is-drop-target' : ''}`}>
    <button ref={setActivatorNodeRef} type="button" className="drag-handle icon-button no-print" {...attributes} {...listeners}
      aria-label={`拖动${label}`} title={`拖动${label}`}><GripVertical size={15} /></button>
    {children}
  </div>;
}

export function SortableList({ ids, enabled, label, onMove, children, kind = 'entry-sortable' }: {
  ids: string[]; enabled: boolean; label: (id: string) => string; onMove: (from: string, to: string) => void;
  children: (id: string) => ReactNode; kind?: string;
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, scrollBehavior: 'auto' }));
  if (!enabled) return <>{ids.map(id => <div key={id} className="static-block">{children(id)}</div>)}</>;
  return <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => {
    if (over && active.id !== over.id) onMove(String(active.id), String(over.id));
  }}>
    <SortableContext items={ids} strategy={verticalListSortingStrategy}>
      {ids.map(id => <Sortable key={id} id={id} label={label(id)} kind={kind}>{children(id)}</Sortable>)}
    </SortableContext>
  </DndContext>;
}
