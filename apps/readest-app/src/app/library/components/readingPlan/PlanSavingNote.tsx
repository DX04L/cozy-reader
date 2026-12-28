import { useCozyAccount } from '@/hooks/useCozyAccount';
import { useTranslation } from '@/hooks/useTranslation';
import { isCozyAccountEnabled } from '@/services/cozyAccount';
import { useReadingPlanStore } from '@/store/readingPlanStore';

/** Says where check marks are kept, and offers signing in when that is only this browser. */
const PlanSavingNote: React.FC = () => {
  const _ = useTranslation();
  const account = useCozyAccount();
  const saving = useReadingPlanStore((state) => state.saving);
  const signedOut = isCozyAccountEnabled() && account === null;
  return (
    <p role='status' className='text-base-content/70 text-sm'>
      {saving === 'account'
        ? _('Saved to your account. Nobody else sees your check marks.')
        : saving === 'failed'
          ? _('Not saved to your account yet. Your check marks are kept in this browser.')
          : _('Your check marks stay in this browser. Nobody else sees them.')}
      {signedOut && (
        <>
          {' '}
          {/* A full load, which the Google sign-in needs. */}
          <a className='underline' href='/auth'>
            {_('Sign in to keep them on every device')}
          </a>
        </>
      )}
    </p>
  );
};

export default PlanSavingNote;
