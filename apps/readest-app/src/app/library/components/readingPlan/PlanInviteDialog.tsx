import { useState } from 'react';
import Dialog from '@/components/Dialog';
import { useTranslation } from '@/hooks/useTranslation';
import { useReadingPlanStore } from '@/store/readingPlanStore';
import type { MyPlan, PlanEvent } from '@/services/readingPlan/engine';
import { inviteUrl, isPlanPeriod } from '@/services/readingPlan/invite';
import { eventDispatcher } from '@/utils/event';

/** Turns a plan into an event, and gives the link that others join it with. */
const PlanInviteDialog: React.FC<{ plan: MyPlan; onClose: () => void }> = ({ plan, onClose }) => {
  const _ = useTranslation();
  const hostEvent = useReadingPlanStore((s) => s.hostEvent);
  const [event, setEvent] = useState<PlanEvent>(
    () =>
      plan.event ?? {
        id: crypto.randomUUID(),
        name: plan.file.title,
        host: '',
        startDate: plan.startDate,
        endDate: plan.endDate,
        restDays: plan.restDays,
      },
  );
  // Someone who joined passes the same invitation on.
  const canEdit = !plan.event || plan.hosting;
  const valid = Boolean(event.name.trim()) && isPlanPeriod(event.startDate, event.endDate);
  const url = inviteUrl(window.location.origin, { file: plan.file, event });
  const keep = () => {
    if (canEdit) hostEvent(plan.id, event);
  };

  const copy = async () => {
    keep();
    try {
      await navigator.clipboard.writeText(url);
      eventDispatcher.dispatch('toast', { type: 'success', message: _('Link copied') });
    } catch {
      eventDispatcher.dispatch('toast', { type: 'error', message: _('Could not copy link') });
    }
  };
  const share = async () => {
    keep();
    try {
      await navigator.share({ title: event.name, url });
    } catch (error) {
      // Closing the share sheet is not a failure.
      if ((error as DOMException)?.name !== 'AbortError') await copy();
    }
  };

  const field = (key: 'name' | 'host' | 'startDate' | 'endDate', label: string, type = 'text') => (
    <label className='flex min-w-0 flex-col gap-1 text-sm'>
      {label}
      <input
        type={type}
        className='input input-bordered eink-bordered min-h-11 w-full'
        maxLength={60}
        value={event[key]}
        disabled={!canEdit}
        onChange={(e) => {
          const { value } = e.target;
          if (value || type === 'text') setEvent((old) => ({ ...old, [key]: value }));
        }}
      />
    </label>
  );

  return (
    <Dialog
      isOpen
      title={_('Invite to Read Together')}
      onClose={onClose}
      aboveKeyboard
      boxClassName='sm:min-w-[460px] sm:max-w-[460px] sm:h-auto sm:max-h-[90%]'
      contentClassName='px-6! py-4!'
    >
      <div className='flex flex-col gap-4 pb-2'>
        <p className='text-base-content/70 text-sm'>
          {_('Whoever opens the link joins with one tap. The plan and dates are filled in.')}
        </p>
        {field('name', _('Event Name'))}
        {field('host', _('Your Nickname'))}
        <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
          {field('startDate', _('Start Date'), 'date')}
          {field('endDate', _('End Date'), 'date')}
        </div>
        {!valid && (
          <p role='alert' className='text-sm'>
            {_('Enter a name, and an end date after the start date.')}
          </p>
        )}
        <div className='flex flex-wrap gap-2'>
          {'share' in navigator && (
            <button
              type='button'
              className='btn btn-primary min-h-11 grow'
              disabled={!valid}
              onClick={share}
            >
              {_('Share Link')}
            </button>
          )}
          <button
            type='button'
            className='btn btn-ghost bg-base-200 eink-bordered min-h-11 grow'
            disabled={!valid}
            onClick={copy}
          >
            {_('Copy Link')}
          </button>
        </div>
      </div>
    </Dialog>
  );
};

export default PlanInviteDialog;
