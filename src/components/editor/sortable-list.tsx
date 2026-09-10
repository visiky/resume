import { createContext, useContext, type ReactNode } from 'react';
import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type KeyboardCoordinateGetter,
} from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';

type SortableData = {
  group: string;
  rawId: string;
  onMove: (from: string, to: string) => void;
};

const SortableRootContext = createContext(false);

const sortableData = (value: unknown): SortableData | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const data = value as Partial<SortableData>;
  return typeof data.group === 'string' && typeof data.rawId === 'string' && typeof data.onMove === 'function'
    ? data as SortableData
    : undefined;
};

const scopedCollisionDetection: CollisionDetection = args => {
  const group = sortableData(args.active.data.current)?.group;
  if (!group) return [];
  return closestCenter({
    ...args,
    droppableContainers: args.droppableContainers.filter(container => sortableData(container.data.current)?.group === group),
  });
};

const scopedKeyboardCoordinates: KeyboardCoordinateGetter = (event, { active, currentCoordinates, context }) => {
  const direction = ['ArrowDown', 'ArrowRight'].includes(event.code) ? 1
    : ['ArrowUp', 'ArrowLeft'].includes(event.code) ? -1 : 0;
  if (!direction) return;
  const activeContainer = context.droppableContainers.get(active);
  const activeData = sortableData(activeContainer?.data.current);
  const activeRect = context.droppableRects.get(active);
  if (!activeData || !activeRect) return;

  const candidates = context.droppableContainers.getEnabled()
    .map(container => ({
      container,
      data: sortableData(container.data.current),
      rect: context.droppableRects.get(container.id),
    }))
    .filter(candidate => candidate.data?.group === activeData.group && candidate.data.rawId !== activeData.rawId && candidate.rect)
    .sort((a, b) => a.rect!.top - b.rect!.top || a.rect!.left - b.rect!.left);
  const logicalItems = candidates.filter((candidate, index) =>
    candidates.findIndex(item => item.data!.rawId === candidate.data!.rawId) === index);
  const activeCenter = activeRect.top + activeRect.height / 2;
  const target = direction > 0
    ? logicalItems.find(candidate => candidate.rect!.top + candidate.rect!.height / 2 > activeCenter)
    : [...logicalItems].reverse().find(candidate => candidate.rect!.top + candidate.rect!.height / 2 < activeCenter);
  if (!target?.rect) return;
  event.preventDefault();
  return {
    x: currentCoordinates.x + target.rect.left - activeRect.left,
    y: currentCoordinates.y + target.rect.top - activeRect.top,
  };
};

function handleDragEnd({ active, over }: DragEndEvent) {
  const activeData = sortableData(active.data.current);
  const overData = sortableData(over?.data.current);
  if (activeData && overData && activeData.group === overData.group && activeData.rawId !== overData.rawId) {
    activeData.onMove(activeData.rawId, overData.rawId);
  }
}

function Sortable({ id, sortableId, group, onMove, children, label, kind }: {
  id: string; sortableId: string; group: string; onMove: (from: string, to: string) => void;
  children: ReactNode; label: string; kind: string;
}) {
  const { setNodeRef, setActivatorNodeRef, transform, transition, attributes, listeners, isDragging, isOver } = useSortable({
    id: sortableId,
    data: { group, rawId: id, onMove } satisfies SortableData,
  });
  return <div ref={setNodeRef} data-sortable-id={id}
    style={{ transform: CSS.Transform.toString(transform), transition }}
    className={`sortable ${kind} ${isDragging ? 'is-dragging' : ''} ${isOver && !isDragging ? 'is-drop-target' : ''}`}>
    <button ref={setActivatorNodeRef} type="button" className="drag-handle icon-button no-print" {...attributes} {...listeners}
      aria-label={`拖动${label}`} title={`拖动${label}`}><GripVertical size={15} /></button>
    {children}
  </div>;
}

function StandaloneSortableContext({ children }: { children: ReactNode }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: scopedKeyboardCoordinates, scrollBehavior: 'auto' }));
  return <DndContext sensors={sensors} collisionDetection={scopedCollisionDetection} onDragEnd={handleDragEnd}>
    {children}
  </DndContext>;
}

export function SortableRoot({ children }: { children: ReactNode }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: scopedKeyboardCoordinates, scrollBehavior: 'auto' }));
  return <SortableRootContext.Provider value>
    <DndContext sensors={sensors} collisionDetection={scopedCollisionDetection} onDragEnd={handleDragEnd}>
      {children}
    </DndContext>
  </SortableRootContext.Provider>;
}

export function SortableList({ ids, enabled, label, onMove, children, kind = 'entry-sortable', group = kind, sortableId }: {
  ids: string[]; enabled: boolean; label: (id: string) => string; onMove: (from: string, to: string) => void;
  children: (id: string) => ReactNode; kind?: string; group?: string; sortableId?: (id: string) => string;
}) {
  const inRootContext = useContext(SortableRootContext);
  if (!enabled) return <>{ids.map(id => <div key={id} className="static-block">{children(id)}</div>)}</>;
  const sortableIds = ids.map(id => sortableId?.(id) ?? `${group}:${id}`);
  const content = <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
    {ids.map((id, index) => <Sortable key={sortableIds[index]} id={id} sortableId={sortableIds[index]}
      group={group} onMove={onMove} label={label(id)} kind={kind}>{children(id)}</Sortable>)}
  </SortableContext>;
  return inRootContext ? content : <StandaloneSortableContext>
    {content}
  </StandaloneSortableContext>;
}
