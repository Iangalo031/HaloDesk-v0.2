import {parseString} from '@fast-csv/parse';
import {catalogKey, catalogUrl, productUrlKey, websiteSource} from './preview-catalog';
import {productPhotoUrl} from './product-media';
import {productGallery} from './product-gallery';
import {syncCatalogLimit, syncCsvLimitBytes, type SyncProduct} from './business-sync-model';
import {RequestError} from './request-security';

const rowLimit = 5_000;
const currencies = new Set(Intl.supportedValuesOf('currency'));
const stockValues = ['in_stock', 'out_of_stock', 'preorder', 'backorder'] as const;
const clean = (value: string | undefined, max: number) => (value ?? '').replace(/[\p{Cc}<>]/gu,' ').replace(/\s+/g,' ').trim().slice(0,max);

export async function readSyncCsv(file: File): Promise<SyncProduct[]> {
  if (!/\.csv$/i.test(file.name) || !file.size || file.size > syncCsvLimitBytes) {
    throw new RequestError('Choose a CSV file up to 2 MB.');
  }
  const text = await file.text();
  const groups = new Map<string, {product: SyncProduct; variantKeys: Set<string>}>();
  const checkedAt = new Date().toISOString();
  let headerSeen = false, rows = 0;
  await new Promise<void>((resolve, reject) => {
    const parser = parseString<Record<string,string>,Record<string,string>>(text, {
      headers: values => values.map(value => value?.trim().toLowerCase()??''),
      ignoreEmpty: true, strictColumnHandling: true, maxRows: rowLimit + 1,
    });
    const fail = (error: unknown) => {
      parser.destroy();
      reject(error instanceof RequestError ? error : new RequestError('The catalog CSV could not be read.'));
    };
    parser.on('headers', (headers: string[]) => {
      headerSeen = headers.includes('name') && headers.includes('product_url');
      if (!headerSeen) fail(new RequestError('The CSV needs name and product_url columns.'));
    });
    parser.on('data-invalid', () => fail(new RequestError('Each CSV row must have the same columns as the header.')));
    parser.on('error', fail);
    parser.on('end', resolve);
    parser.on('data', (row: Record<string,string>) => {
      rows++;
      try {
        if (rows > rowLimit) throw new RequestError(`Upload up to ${rowLimit} catalog rows per sync.`);
        const name = clean(row.name,90);
        const link = websiteSource(row.product_url?.trim());
        const url = link && catalogUrl(link.href,link);
        if (!catalogKey(name) || !url || (url.pathname === '/' && !url.search)) {
          throw new RequestError(`CSV row ${rows+1} needs a product name and a public product URL.`);
        }
        const sku = clean(row.sku,64), size = clean(row.size,40) || null, color = clean(row.color,50) || null;
        const currency = row.currency?.trim().toUpperCase() ?? '';
        const amount = row.price?.trim() ?? '';
        if (amount && (!/^\d{1,8}(?:\.\d{1,3})?$/.test(amount) || !currencies.has(currency))) {
          throw new RequestError(`CSV row ${rows+1} needs a numeric price and a valid currency code, such as PHP.`);
        }
        const stock = row.stock?.trim().toLowerCase() ?? '';
        const availability = stockValues.find(value => value === stock) ?? null;
        if (stock && !availability) throw new RequestError(`CSV row ${rows+1} has an unsupported stock value.`);
        const asset = row.image_url?.trim();
        const photo = asset ? productPhotoUrl(asset) : null;
        if (asset && !photo) throw new RequestError(`CSV row ${rows+1} needs a public HTTPS image URL.`);
        const extra = (row.gallery_image_urls ?? '').split('|').map(value => value.trim()).filter(Boolean);
        if (extra.some(value => !productPhotoUrl(value))) throw new RequestError(`CSV row ${rows+1} has an invalid gallery image URL.`);
        const key = url.origin + productUrlKey(url.href,url);
        const source = {url: url.href, checkedAt};
        const group = groups.get(key) ?? {product: {
          name, category: clean(row.category,70), description: clean(row.description,240), url: key,
          variants: [], ...(photo ? {photo: {url: photo, source}} : {}),
        },variantKeys: new Set<string>()};
        if (catalogKey(group.product.name) !== catalogKey(name)) {
          throw new RequestError(`CSV row ${rows+1} assigns a different product name to an earlier URL.`);
        }
        if (!group.product.photo && photo) group.product.photo = {url: photo, source};
        const images = [photo, ...extra].filter((value):value is string => !!value).map(url => ({url,
          ...(color ? {colors:[color]} : {}), ...(sku ? {skus:[sku]} : {})}));
        const gallery = productGallery([...(group.product.gallery?.photos ?? []), ...images],source,group.product.gallery?.limited,group.product.url??undefined);
        if (gallery) group.product.gallery = gallery;
        if (size || color || amount || availability || sku) {
          const variantKey = JSON.stringify([catalogKey(size ?? ''),catalogKey(color ?? ''),sku.toLowerCase()]);
          if (group.variantKeys.has(variantKey)) throw new RequestError(`CSV row ${rows+1} repeats an earlier variant.`);
          if (group.variantKeys.size >= 100) throw new RequestError(`CSV row ${rows+1} exceeds 100 variants for one product.`);
          group.variantKeys.add(variantKey);
          group.product.variants!.push({size,color,price:amount?{amount:Number(amount),currency}:null,
            stock:availability,url:url.href,source,...(sku?{sku}:{}),...(photo?{photo:{url:photo}}:{})});
        }
        groups.set(key,group);
        if (groups.size > syncCatalogLimit) throw new RequestError(`Upload up to ${syncCatalogLimit} different products per sync.`);
      } catch (error) {
        fail(error);
      }
    });
  });
  if (!headerSeen || !groups.size) throw new RequestError('The CSV does not contain any products.');
  return [...groups.values()].map(({product})=>product);
}
