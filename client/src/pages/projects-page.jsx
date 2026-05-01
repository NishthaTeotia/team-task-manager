import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { FolderKanban, Plus, Loader2 } from 'lucide-react';

import { api, apiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea, FieldError } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { PageLoader } from '@/components/ui/spinner';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/layout/page-header';
import { formatDate } from '@/lib/utils';

export function ProjectsPage() {
  const [createOpen, setCreateOpen] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: async () => (await api.get('/projects')).data,
  });

  const projects = data?.projects || [];

  return (
    <>
      <PageHeader
        title="Projects"
        description="All projects you belong to. Create a new one to start collaborating."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            New project
          </Button>
        }
      />

      {isLoading ? (
        <PageLoader />
      ) : projects.length === 0 ? (
        <Card>
          <CardContent className="p-0">
            <EmptyState
              icon={FolderKanban}
              title="No projects yet"
              description="Create your first project to start organizing tasks with your team."
              action={
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Create project
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </div>
      )}

      <CreateProjectModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </>
  );
}

function ProjectCard({ project }) {
  const c = project.taskCounts || { total: 0, todo: 0, inProgress: 0, done: 0, overdue: 0 };
  const completion = c.total ? Math.round((c.done / c.total) * 100) : 0;

  return (
    <Link to={`/projects/${project.id}`} className="block group">
      <Card className="h-full hover:shadow-md hover:-translate-y-0.5 transition-all">
        <CardContent className="p-5">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="min-w-0">
              <h3 className="font-semibold text-base truncate group-hover:text-primary transition-colors">
                {project.name}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Updated {formatDate(project.updatedAt)}
              </p>
            </div>
            {project.myRole === 'admin' && (
              <Badge className="bg-indigo-100 text-indigo-700 capitalize">{project.myRole}</Badge>
            )}
          </div>

          {project.description ? (
            <p className="text-sm text-muted-foreground line-clamp-2 min-h-[2.5rem]">
              {project.description}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground italic min-h-[2.5rem]">No description</p>
          )}

          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground mb-1.5">
              <span>{c.done}/{c.total} tasks done</span>
              <span className="font-medium tabular-nums">{completion}%</span>
            </div>
            <div className="h-1.5 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-violet-500"
                style={{ width: `${completion}%` }}
              />
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              {c.inProgress} in progress
            </span>
            {c.overdue > 0 && (
              <span className="flex items-center gap-1.5 text-rose-600 font-medium">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                {c.overdue} overdue
              </span>
            )}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

function CreateProjectModal({ open, onClose }) {
  const qc = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ defaultValues: { name: '', description: '' } });

  const mutation = useMutation({
    mutationFn: async (values) => (await api.post('/projects', values)).data,
    onSuccess: () => {
      toast.success('Project created');
      qc.invalidateQueries({ queryKey: ['projects'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      reset();
      onClose();
    },
    onError: (err) => toast.error(apiError(err, 'Could not create project')),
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
      title="New project"
      description="Give your project a name and optional description. You'll be added as the project admin."
    >
      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
        <div>
          <Label htmlFor="name">Project name</Label>
          <Input
            id="name"
            autoFocus
            placeholder="e.g. Q3 Marketing Launch"
            {...register('name', {
              required: 'Name is required',
              minLength: { value: 2, message: 'At least 2 characters' },
            })}
          />
          <FieldError>{errors.name?.message}</FieldError>
        </div>
        <div>
          <Label htmlFor="description">Description (optional)</Label>
          <Textarea
            id="description"
            placeholder="What is this project about?"
            {...register('description')}
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={handleClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Create project
          </Button>
        </div>
      </form>
    </Modal>
  );
}
