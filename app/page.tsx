import HaloDeskLanding from '../components/marketing/HaloDeskLanding';
import {googleOwnerConfiguration} from '@/lib/google-owner';
import {facebookReadiness} from '@/lib/facebook/config';
import {publicSignupEnabled} from '@/lib/owner-onboarding';

export default function Home() {
  return <HaloDeskLanding googleEnabled={!!googleOwnerConfiguration()} facebookEnabled={facebookReadiness().ready} signupEnabled={publicSignupEnabled()}/>;
}
