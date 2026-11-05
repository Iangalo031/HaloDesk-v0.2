import {getOwner} from '../owner-auth';
import {RequestError} from '../request-security';
export async function facebookOwner(){const owner=await getOwner();if(!owner||owner.force_password_change)throw new RequestError('Sign in to your owner account first.',401,'OWNER_REQUIRED');return owner;}
