import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FolderKanban,
  ListTodo,
  TrendingUp,
} from 'lucide-react';

import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { PageHeader } from '@/components/layout/page-header';
import { PageLoader } from '@/components/ui/spinner';
import { EmptyState } from '@/components/ui/empty-state';
import {
  formatDate,
  isOverdue,
  PRIORITY_TONE,
  STATUS_LABEL,
  STATUS_TONE,
  cn,
} from '@/lib/utils';
import { useAuth } from '@/context/auth-context';

export function DashboardPage() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => (await api.get('/dashboard')).data,
  });

  if (isLoading) return <PageLoader />;

  const counts = data?.counts || { total: 0, todo: 0, inProgress: 0, done: 0, overdue: 0 };
  const completion = counts.total ? Math.round((counts.done / counts.total) * 100) : 0;

  const stats = [
    { label: 'Projects', value: data?.projectCount ?? 0, icon: FolderKanban, tone: 'text-indigo-600 bg-indigo-50' },
    { label: 'Open tasks', value: counts.todo + counts.inProgress, icon: ListTodo, tone: 'text-blue-600 bg-blue-50' },
    { label: 'Completed', value: counts.done, icon: CheckCircle2, tone: 'text-emerald-600 bg-emerald-50' },
    { label: 'Overdue', value: counts.overdue, icon: AlertTriangle, tone: 'text-rose-600 bg-rose-50' },
  ];

  return (
    <>
      <PageHeader
        title={`Welcome back, ${user?.name?.split(' ')[0] || ''}`}
        description="Here's what's happening across your projects today."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardContent className="p-5 flex items-center gap-4">
              <div className={cn('h-11 w-11 rounded-lg flex items-center justify-center', s.tone)}>
                <s.icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground font-medium">
                  {s.label}
                </p>
                <p className="text-2xl font-semibold">{s.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="mb-6">
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-primary" />
              Overall completion
            </CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              {counts.done} of {counts.total} tasks done across all your projects.
            </p>
          </div>
          <div className="text-3xl font-semibold tabular-nums">{completion}%</div>
        </CardHeader>
        <CardContent>
          <div className="h-3 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-500"
              style={{ width: `${completion}%` }}
            />
          </div>
          <div className="flex flex-wrap gap-3 mt-4 text-xs text-muted-foreground">
            <Legend dot="bg-slate-400" label={`${counts.todo} to do`} />
            <Legend dot="bg-amber-500" label={`${counts.inProgress} in progress`} />
            <Legend dot="bg-emerald-500" label={`${counts.done} done`} />
            <Legend dot="bg-rose-500" label={`${counts.overdue} overdue`} />
          </div>
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        <TaskListCard
          title="My open tasks"
          icon={Clock}
          tasks={data?.myOpenTasks}
          emptyTitle="You're all caught up"
          emptyDescription="No open tasks assigned to you. Take a moment to celebrate."
        />
        <TaskListCard
          title="Overdue across team"
          icon={AlertTriangle}
          tone="rose"
          tasks={data?.overdueTasks}
          emptyTitle="Nothing overdue"
          emptyDescription="Your team is on schedule. Great work!"
        />
      </div>
    </>
  );
}

function Legend({ dot, label }) {
  return (
    <div className="flex items-center gap-2">
      <span className={cn('h-2.5 w-2.5 rounded-full', dot)} />
      {label}
    </div>
  );
}

function TaskListCard({ title, icon: Icon, tone = 'primary', tasks = [], emptyTitle, emptyDescription }) {
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className={cn('h-5 w-5', tone === 'rose' ? 'text-rose-600' : 'text-primary')} />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1">
        {tasks.length === 0 ? (
          <EmptyState icon={Icon} title={emptyTitle} description={emptyDescription} />
        ) : (
          <ul className="divide-y">
            {tasks.map((t) => (
              <li key={t.id} className="py-3 first:pt-0 last:pb-0">
                <Link
                  to={`/projects/${t.projectId}`}
                  className="flex items-start justify-between gap-3 group"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-sm group-hover:text-primary transition-colors truncate">
                      {t.title}
                    </p>
                    <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                      <Badge className={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</Badge>
                      <Badge className={PRIORITY_TONE[t.priority]}>{t.priority}</Badge>
                      {t.dueDate && (
                        <span
                          className={cn(
                            'text-xs',
                            isOverdue(t.dueDate, t.status)
                              ? 'text-rose-600 font-medium'
                              : 'text-muted-foreground'
                          )}
                        >
                          Due {formatDate(t.dueDate)}
                        </span>
                      )}
                    </div>
                  </div>
                  {t.assigneeName && <Avatar name={t.assigneeName} size="sm" />}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
