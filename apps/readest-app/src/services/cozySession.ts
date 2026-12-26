import { signOutOfCozy } from './cozyAccount';
import { enterProfile } from './cozyProfile';
import { clearCozyDriveGrants } from './sync/providers/cozy/cozyDrive';

/** Signs out and leaves nothing of the account open in this browser. */
export async function endCozySession() {
  await signOutOfCozy();
  clearCozyDriveGrants();
  enterProfile('');
}
