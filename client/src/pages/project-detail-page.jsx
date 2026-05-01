import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';

import { api, apiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input, Label, Textarea, Select, FieldError } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Avatar } from '@/components/ui/avatar';
import { PageLoader } from '@/components/ui/spinner';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/layout/page-header';
import {
  cn,
  formatDate,
  isOverdue,
  PRIORITY_TONE,
  STATUS_LABEL,
  STATUS_TONE,
} from '@/lib/utils';
import { useAuth } from '@/context/auth-context';

const STATUSES = ['todo', 'in_progress', 'done'];

export function ProjectDetailPage() {
  const { id } = useParams();
  const projectId = Number(id);
  const navigate = useNavigate();
  const { user } = useAuth();

  const projectQuery = useQuery({
    queryKey: ['project', projectId],
    queryFn: async () => (await api.get(`/projects/${projectId}`)).data,
    enabled: Number.isFinite(projectId),
  });

  const tasksQuery = useQuery({
    queryKey: ['project-tasks', projectId],
    queryFn: async () => (await api.get(`/projects/${projectId}/tasks`)).data,
    enabled: Number.isFinite(projectId),
  });

  const [tab, setTab] = useState('board');
  const [taskModal, setTaskModal] = useState({ open: false, task: null });
  const [memberModal, setMemberModal] = useState(false);
  const [editProject, setEditProject] = useState(false);
  const [confirmDeleteProject, setConfirmDeleteProject] = useState(false);

  if (projectQuery.isLoading || tasksQuery.isLoading) return <PageLoader />;
  if (projectQuery.isError) {
    return (
      <Card>
        <CardContent>
          <EmptyState
            icon={AlertTriangle}
            title="Couldn't load project"
            description={apiError(projectQuery.error)}
            action={<Button onClick={() => navigate('/projects')}>Back to projects</Button>}
          />
        </CardContent>
      </Card>
    );
  }

  const project = projectQuery.data.project;
  const members = projectQuery.data.members;
  const tasks = tasksQuery.data?.tasks || [];
  const isAdmin = project.myRole === 'admin' || user?.globalRole === 'admin';

  return (
    <>
      <button
        onClick={() => navigate('/projects')}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to projects
      </button>

      <PageHeader
        title={project.name}
        description={project.description || 'No description provided.'}
        actions={
          <div className="flex items-center gap-2">
            {isAdmin && (
              <>
                <Button variant="outline" size="sm" onClick={() => setEditProject(true)}>
                  <Pencil className="h-4 w-4" />
                  Edit
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                  onClick={() => setConfirmDeleteProject(true)}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </Button>
              </>
            )}
            <Button onClick={() => setTaskModal({ open: true, task: null })}>
              <Plus className="h-4 w-4" />
              New task
            </Button>
          </div>
        }
      />

      <div className="flex items-center gap-1 border-b mb-6">
        <TabButton active={tab === 'board'} onClick={() => setTab('board')}>
          Board <span className="text-muted-foreground ml-1">{tasks.length}</span>
        </TabButton>
        <TabButton active={tab === 'members'} onClick={() => setTab('members')}>
          Members <span className="text-muted-foreground ml-1">{members.length}</span>
        </TabButton>
      </div>

      {tab === 'board' && (
        <TaskBoard
          tasks={tasks}
          members={members}
          isAdmin={isAdmin}
          currentUserId={user?.id}
          projectId={projectId}
          onEdit={(task) => setTaskModal({ open: true, task })}
        />
      )}

      {tab === 'members' && (
        <MembersList
          members={members}
          isAdmin={isAdmin}
          ownerId={project.ownerId}
          projectId={projectId}
          onAdd={() => setMemberModal(true)}
        />
      )}

      <TaskFormModal
        open={taskModal.open}
        onClose={() => setTaskModal({ open: false, task: null })}
        task={taskModal.task}
        members={members}
        projectId={projectId}
      />

      <AddMemberModal
        open={memberModal}
        onClose={() => setMemberModal(false)}
        existingMemberIds={new Set(members.map((m) => m.id))}
        projectId={projectId}
      />

      <EditProjectModal
        open={editProject}
        onClose={() => setEditProject(false)}
        project={project}
      />

      <ConfirmDeleteProjectModal
        open={confirmDeleteProject}
        onClose={() => setConfirmDeleteProject(false)}
        project={project}
      />
    </>
  );
}

function TabButton({ active, children, onClick }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors',
        active
          ? 'border-primary text-primary'
          : 'border-transparent text-muted-foreground hover:text-foreground'
      )}
    >
      {children}
    </button>
  );
}

// ─── Board ────────────────────────────────────────────────────────────
function TaskBoard({ tasks, members, isAdmin, currentUserId, projectId, onEdit }) {
  const grouped = useMemo(() => {
    const g = { todo: [], in_progress: [], done: [] };
    for (const t of tasks) g[t.status]?.push(t);
    return g;
  }, [tasks]);

  if (tasks.length === 0) {
    return (
      <Card>
        <CardContent className="p-0">
          <EmptyState
            title="No tasks yet"
            description="Create your first task to start tracking work in this project."
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid md:grid-cols-3 gap-4">
      {STATUSES.map((status) => (
        <Column
          key={status}
          status={status}
          tasks={grouped[status]}
          members={members}
          isAdmin={isAdmin}
          currentUserId={currentUserId}
          projectId={projectId}
          onEdit={onEdit}
        />
      ))}
    </div>
  );
}

function Column({ status, tasks, members, isAdmin, currentUserId, projectId, onEdit }) {
  return (
    <div className="bg-muted/40 rounded-lg p-3 flex flex-col">
      <div className="flex items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'h-2.5 w-2.5 rounded-full',
              status === 'todo' && 'bg-slate-400',
              status === 'in_progress' && 'bg-amber-500',
              status === 'done' && 'bg-emerald-500'
            )}
          />
          <h4 className="text-sm font-semibold">{STATUS_LABEL[status]}</h4>
          <Badge className="bg-card border">{tasks.length}</Badge>
        </div>
      </div>
      <div className="space-y-2.5 min-h-[100px]">
        {tasks.map((t) => (
          <TaskCard
            key={t.id}
            task={t}
            members={members}
            isAdmin={isAdmin}
            currentUserId={currentUserId}
            projectId={projectId}
            onEdit={() => onEdit(t)}
          />
        ))}
      </div>
    </div>
  );
}

function TaskCard({ task, members, isAdmin, currentUserId, projectId, onEdit }) {
  const qc = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);

  const updateStatus = useMutation({
    mutationFn: async (status) =>
      (await api.patch(`/tasks/${task.id}`, { status })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['project-tasks', projectId] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.error(apiError(err, 'Could not update status')),
  });

  const deleteTask = useMutation({
    mutationFn: async () => api.delete(`/tasks/${task.id}`),
    onSuccess: () => {
      toast.success('Task deleted');
      qc.invalidateQueries({ queryKey: ['project-tasks', projectId] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.error(apiError(err, 'Could not delete task')),
  });

  const canDelete = isAdmin || task.createdBy === currentUserId;
  const overdue = isOverdue(task.dueDate, task.status);

  return (
    <div className="bg-card border rounded-md p-3 shadow-sm hover:shadow-md transition-shadow group">
      <div className="flex items-start justify-between gap-2">
        <h5 className="text-sm font-medium flex-1 leading-snug">{task.title}</h5>
        <div className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            onBlur={() => setTimeout(() => setMenuOpen(false), 150)}
            className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-muted-foreground hover:text-foreground rounded p-0.5"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-6 z-20 bg-card border rounded-md shadow-lg py-1 w-36">
              <button
                onClick={onEdit}
                className="w-full text-left px-3 py-1.5 text-sm hover:bg-accent flex items-center gap-2"
              >
                <Pencil className="h-3.5 w-3.5" /> Edit
              </button>
              {canDelete && (
                <button
                  onClick={() => deleteTask.mutate()}
                  className="w-full text-left px-3 py-1.5 text-sm text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {task.description && (
        <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2">{task.description}</p>
      )}

      <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
        <Badge className={cn(PRIORITY_TONE[task.priority], 'capitalize')}>{task.priority}</Badge>
        {task.dueDate && (
          <Badge
            className={cn(
              'flex items-center gap-1',
              overdue ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'
            )}
          >
            <Calendar className="h-3 w-3" />
            {formatDate(task.dueDate)}
          </Badge>
        )}
      </div>

      <div className="flex items-center justify-between mt-3 pt-3 border-t">
        <div className="flex items-center gap-2 min-w-0">
          {task.assigneeName ? (
            <>
              <Avatar name={task.assigneeName} size="sm" />
              <span className="text-xs text-muted-foreground truncate">{task.assigneeName}</span>
            </>
          ) : (
            <span className="text-xs text-muted-foreground italic">Unassigned</span>
          )}
        </div>
        <Select
          value={task.status}
          onChange={(e) => updateStatus.mutate(e.target.value)}
          className="h-7 text-xs px-2 py-0 w-auto"
          disabled={updateStatus.isPending}
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}

// ─── Members ──────────────────────────────────────────────────────────
function MembersList({ members, isAdmin, ownerId, projectId, onAdd }) {
  const qc = useQueryClient();

  const updateRole = useMutation({
    mutationFn: async ({ userId, role }) =>
      (await api.patch(`/projects/${projectId}/members/${userId}`, { role })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['project', projectId] });
      toast.success('Role updated');
    },
    onError: (err) => toast.error(apiError(err, 'Could not update role')),
  });

  const removeMember = useMutation({
    mutationFn: async (userId) => api.delete(`/projects/${projectId}/members/${userId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['project', projectId] });
      toast.success('Member removed');
    },
    onError: (err) => toast.error(apiError(err, 'Could not remove member')),
  });

  return (
    <Card>
      <CardContent className="p-0">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-muted-foreground" />
            <h3 className="font-semibold">Team members</h3>
          </div>
          {isAdmin && (
            <Button size="sm" onClick={onAdd}>
              <UserPlus className="h-4 w-4" />
              Add member
            </Button>
          )}
        </div>
        <ul className="divide-y">
          {members.map((m) => (
            <li key={m.id} className="flex items-center justify-between px-6 py-3 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={m.name} />
                <div className="min-w-0">
                  <p className="font-medium text-sm truncate">
                    {m.name}
                    {m.id === ownerId && (
                      <Badge className="ml-2 bg-violet-100 text-violet-700">Owner</Badge>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">{m.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {isAdmin && m.id !== ownerId ? (
                  <>
                    <Select
                      value={m.role}
                      onChange={(e) => updateRole.mutate({ userId: m.id, role: e.target.value })}
                      className="h-9 w-32 text-xs"
                    >
                      <option value="member">Member</option>
                      <option value="admin">Admin</option>
                    </Select>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-rose-600 hover:bg-rose-50"
                      onClick={() => removeMember.mutate(m.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </>
                ) : (
                  <Badge className="capitalize">{m.role}</Badge>
                )}
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

// ─── Modals ───────────────────────────────────────────────────────────
function TaskFormModal({ open, onClose, task, members, projectId }) {
  const qc = useQueryClient();
  const isEdit = !!task;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    defaultValues: {
      title: '',
      description: '',
      status: 'todo',
      priority: 'medium',
      dueDate: '',
      assigneeId: '',
    },
    values: task
      ? {
          title: task.title,
          description: task.description || '',
          status: task.status,
          priority: task.priority,
          dueDate: task.dueDate ? task.dueDate.slice(0, 10) : '',
          assigneeId: task.assigneeId ?? '',
        }
      : undefined,
  });

  const mutation = useMutation({
    mutationFn: async (values) => {
      const payload = {
        title: values.title,
        description: values.description || null,
        status: values.status,
        priority: values.priority,
        dueDate: values.dueDate || null,
        assigneeId: values.assigneeId ? Number(values.assigneeId) : null,
      };
      if (isEdit) return (await api.patch(`/tasks/${task.id}`, payload)).data;
      return (await api.post(`/projects/${projectId}/tasks`, payload)).data;
    },
    onSuccess: () => {
      toast.success(isEdit ? 'Task updated' : 'Task created');
      qc.invalidateQueries({ queryKey: ['project-tasks', projectId] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      reset();
      onClose();
    },
    onError: (err) => toast.error(apiError(err, 'Could not save task')),
  });

  const handleClose = () => {
    if (!mutation.isPending) {
      reset();
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={isEdit ? 'Edit task' : 'New task'}
      description={isEdit ? 'Update the details below.' : 'Add a new task to this project.'}
      size="lg"
    >
      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
        <div>
          <Label htmlFor="title">Title</Label>
          <Input
            id="title"
            autoFocus
            placeholder="What needs to be done?"
            {...register('title', {
              required: 'Title is required',
              minLength: { value: 2, message: 'At least 2 characters' },
            })}
          />
          <FieldError>{errors.title?.message}</FieldError>
        </div>

        <div>
          <Label htmlFor="description">Description</Label>
          <Textarea id="description" placeholder="Optional details" {...register('description')} />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="status">Status</Label>
            <Select id="status" {...register('status')}>
              <option value="todo">To do</option>
              <option value="in_progress">In progress</option>
              <option value="done">Done</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="priority">Priority</Label>
            <Select id="priority" {...register('priority')}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="dueDate">Due date</Label>
            <Input id="dueDate" type="date" {...register('dueDate')} />
          </div>
          <div>
            <Label htmlFor="assigneeId">Assignee</Label>
            <Select id="assigneeId" {...register('assigneeId')}>
              <option value="">Unassigned</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={handleClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? 'Save changes' : 'Create task'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function AddMemberModal({ open, onClose, existingMemberIds, projectId }) {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('member');

  const { data, isLoading } = useQuery({
    queryKey: ['users-search', q],
    queryFn: async () => (await api.get('/users', { params: q ? { q } : {} })).data,
    enabled: open,
  });

  const mutation = useMutation({
    mutationFn: async (userId) =>
      (await api.post(`/projects/${projectId}/members`, { userId, role })).data,
    onSuccess: () => {
      toast.success('Member added');
      qc.invalidateQueries({ queryKey: ['project', projectId] });
    },
    onError: (err) => toast.error(apiError(err, 'Could not add member')),
  });

  const candidates = (data?.users || []).filter((u) => !existingMemberIds.has(u.id));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a member"
      description="Search for a user and choose their role on this project."
    >
      <div className="space-y-3">
        <div className="flex gap-2">
          <Input
            placeholder="Search by name or email"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoFocus
          />
          <Select value={role} onChange={(e) => setRole(e.target.value)} className="w-32">
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </Select>
        </div>

        <div className="max-h-72 overflow-y-auto scrollbar-thin border rounded-md">
          {isLoading ? (
            <div className="p-6 text-center text-sm text-muted-foreground">Searching...</div>
          ) : candidates.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">
              {q ? 'No matching users found.' : 'No more users to add.'}
            </div>
          ) : (
            <ul className="divide-y">
              {candidates.map((u) => (
                <li key={u.id} className="flex items-center justify-between p-3 gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={u.name} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{u.name}</p>
                      <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => mutation.mutate(u.id)}
                    disabled={mutation.isPending && mutation.variables === u.id}
                  >
                    Add
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex justify-end pt-2">
          <Button variant="ghost" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function EditProjectModal({ open, onClose, project }) {
  const qc = useQueryClient();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    values: { name: project?.name || '', description: project?.description || '' },
  });

  const mutation = useMutation({
    mutationFn: async (values) => (await api.patch(`/projects/${project.id}`, values)).data,
    onSuccess: () => {
      toast.success('Project updated');
      qc.invalidateQueries({ queryKey: ['project', project.id] });
      qc.invalidateQueries({ queryKey: ['projects'] });
      onClose();
    },
    onError: (err) => toast.error(apiError(err, 'Could not update project')),
  });

  return (
    <Modal open={open} onClose={onClose} title="Edit project">
      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
        <div>
          <Label htmlFor="ep-name">Project name</Label>
          <Input
            id="ep-name"
            {...register('name', { required: 'Name is required' })}
          />
          <FieldError>{errors.name?.message}</FieldError>
        </div>
        <div>
          <Label htmlFor="ep-desc">Description</Label>
          <Textarea id="ep-desc" {...register('description')} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Save changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ConfirmDeleteProjectModal({ open, onClose, project }) {
  const qc = useQueryClient();
  const navigate = useNavigate();

  const mutation = useMutation({
    mutationFn: async () => api.delete(`/projects/${project.id}`),
    onSuccess: () => {
      toast.success('Project deleted');
      qc.invalidateQueries({ queryKey: ['projects'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      navigate('/projects', { replace: true });
    },
    onError: (err) => toast.error(apiError(err, 'Could not delete project')),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Delete this project?"
      description="This will permanently remove the project, all its tasks, and member assignments. This action cannot be undone."
    >
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="destructive"
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending}
        >
          {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          Delete project
        </Button>
      </div>
    </Modal>
  );
}
