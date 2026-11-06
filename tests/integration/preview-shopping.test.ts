// Retains the old filename so copy-over upgrades replace the retired test suite.
import {it,expect} from 'vitest';
import * as reply from '@/lib/preview-reply';
import * as business from '@/lib/preview-business';
import * as shopping from '@/lib/preview-shopping';
it('copy-over upgrades leave retired answer modules inert',()=>{
 for(const module of [reply,business,shopping])expect(Object.keys(module)).toEqual([]);
});
