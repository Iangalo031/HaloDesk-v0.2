import {describe, expect, it} from 'vitest';
import {planShopping, shoppingReply} from '@/lib/preview-shopping';
import type {PreviewProduct, PreviewVariant} from '@/lib/preview-catalog';

const site = 'https://studio-one.com';
function variant(size: string, color: string, amount: number, currency = 'PHP'): PreviewVariant {
  return {size, color, price: {amount, currency}, stock: 'in_stock', url: null, source: {url: site, checkedAt: '2026-11-06T07:00:00Z'}};
}
function product(name: string, variants: PreviewVariant[]): PreviewProduct {
  return {name, variants, description: 'Training shorts', category: 'Shorts', url: site + '/products/' + name.toLowerCase()};
}
const availability = {action:'availability', mode:'new', query:'shorts', size:null, color:null};

describe('reliable website shopping replies', () => {
  it('keeps size and color on the same variant and exposes partial matches with a relevant link', () => {
    const catalog = [product('Sprint', [variant('Medium', 'Black', 420), variant('Large', 'Navy', 500)])];
    const request = planShopping('May shorts ba kayong Large?', availability, [], catalog, null)!;
    const followUp = planShopping('black sana', null, [], catalog, request.context)!;
    const reply = shoppingReply(followUp.action, followUp.context, catalog, site, true);
    expect(reply.reply).toContain('hindi ko makumpirma ang L + black sa iisang variant');
    expect(reply.reply).toContain('Sprint · Medium / Black');
    expect(reply.reply).not.toMatch(/may stock|₱420|₱500/);
    expect(reply.links).toEqual([{label:'Sprint',url:site+'/products/sprint'}]);
  });

  it('updates only the changed size and handles a new product as a new search', () => {
    const catalog = [product('Sprint', [variant('Large (L)', 'Black', 510), variant('Medium', 'Black', 490)])];
    const first = planShopping('May Large na black na shorts?', availability, [], catalog, null)!;
    expect(shoppingReply(first.action, first.context, catalog, site, true).reply).toContain('Large (L) / Black');
    const changed = planShopping('Medium pala', {action:'find', mode:'new'}, [], catalog, first.context)!;
    expect(changed.context).toMatchObject({action:'availability',query:'shorts',size:'medium',color:'black'});
    const answer = shoppingReply(changed.action, changed.context, catalog, site, true);
    expect(answer.reply).toContain('Medium / Black');
    expect(answer.reply).not.toContain('Large');
    const reset = planShopping('May belts naman kayo?', {action:'find',mode:'refine',query:'belts'}, [], catalog, changed.context)!;
    expect(reset.context).toMatchObject({query:'belts',size:null,color:null,productIds:[]});
  });

  it('keeps different currencies and non-comparable prices out of the cheapest ranking', () => {
    const catalog = [product('Sprint', [variant('Large', 'Black', 510)]), product('Trail', [variant('L', 'Black', 11, 'USD')])];
    const first = planShopping('May Large na black na shorts?', availability, [], catalog, null)!;
    const followUp = planShopping('Alin ang mas mura?', null, [], catalog, first.context)!;
    const reply = shoppingReply(followUp.action, followUp.context, catalog, site, true);
    expect(reply.reply).toContain('Kulang po ang presyo sa parehong currency');
    expect(reply.reply).not.toContain('pinakamababa');
    expect(reply.reply).toMatch(/₱510\.00/);
    expect(reply.reply).toMatch(/USD\s+11\.00/);
  });
});
