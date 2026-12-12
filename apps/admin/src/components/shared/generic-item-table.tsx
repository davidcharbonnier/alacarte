import type { components } from '@alacarte/api-client';
import { displayValue, localized, type SchemaField } from '@alacarte/domain';
import { Badge } from '@alacarte/ui/components/badge';
import { Button } from '@alacarte/ui/components/button';
import { Input } from '@alacarte/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@alacarte/ui/components/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@alacarte/ui/components/table';
import { TypeIcon } from '@alacarte/ui/components/type-icon';
import { cn } from '@alacarte/ui/lib/utils';
import { Link } from '@tanstack/react-router';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Eye,
  Image,
  Package,
  Search,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { $api } from '../../lib/api/client';
import { useSchema } from '../../lib/context/schema-context';
import { i18n } from '../../lib/i18n';
import { Spinner } from './spinner';

const PAGE_SIZES = [10, 20, 50];

type ItemOut = components['schemas']['ItemOut'];

function getFieldValue(item: ItemOut, fieldKey: string) {
  if (fieldKey === 'image_url') return item.image_url;
  if (fieldKey === 'id') return item.id;
  if (fieldKey === 'name') return item.name;
  return item.field_values[fieldKey];
}

function formatCellValue(field: SchemaField, value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  if (field.field_type === 'checkbox') return i18n.t(value ? 'yes' : 'no');
  return displayValue(field, value, i18n.language) || '—';
}

export function GenericItemTable({ itemType }: { itemType: string }) {
  const { t } = useTranslation();
  const { schema, fields, isLoading: schemaLoading } = useSchema(itemType);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[1]);
  const [hasImageFilter, setHasImageFilter] = useState<boolean | undefined>(undefined);
  const [sort, setSort] = useState({ field: 'name', desc: false });

  // Debounce search → reset to first page when the debounced value changes.
  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [search]);

  const sortParam = `${sort.desc ? '-' : ''}${sort.field}`;

  const { data, isLoading: itemsLoading } = $api.useQuery(
    'get',
    '/api/items/{type}',
    {
      params: {
        path: { type: itemType },
        query: {
          page,
          per_page: pageSize,
          search: debouncedSearch || undefined,
          'filter[has_image]': hasImageFilter,
          sort: sortParam,
        },
      },
    },
    // ponytail: keep the previous page's data visible while the next page loads.
    { placeholderData: (prev) => prev },
  );

  const items = data?.items || [];
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const isLoading = schemaLoading || itemsLoading;

  const tableColumns = useMemo<SchemaField[]>(() => {
    const uniqueFields = schema?.unique_fields || [];
    // The fixed Name column already shows `name`.
    const columns = fields.filter((f) => f.key !== 'name');
    if (uniqueFields.length > 0) {
      return columns
        .filter((f) => uniqueFields.includes(f.key))
        .sort((a, b) => uniqueFields.indexOf(a.key) - uniqueFields.indexOf(b.key))
        .slice(0, 5);
    }
    return columns.sort((a, b) => a.order - b.order).slice(0, 5);
  }, [schema, fields]);

  const toggleSort = (field: string) => {
    setSort((s) => ({ field, desc: s.field === field && !s.desc }));
    setPage(1);
  };

  const toggleImageFilter = (value: boolean) => {
    setHasImageFilter(hasImageFilter === value ? undefined : value);
    setPage(1);
  };

  const sortableHead = (field: string, label: string) => (
    <TableHead
      key={field}
      aria-sort={sort.field === field ? (sort.desc ? 'descending' : 'ascending') : 'none'}
    >
      <button
        type="button"
        onClick={() => toggleSort(field)}
        className="inline-flex items-center gap-1 uppercase outline-none hover:text-foreground focus-visible:text-foreground"
      >
        {label}
        {sort.field === field &&
          (sort.desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
      </button>
    </TableHead>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative max-w-[480px] min-w-[280px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            aria-label={t('search')}
            placeholder={t('admin.searchItems', {
              name: schema
                ? localized(schema.plural_name, i18n.language).toLowerCase()
                : t('admin.items'),
            })}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {(
          [
            [true, t('admin.hasImage'), Image],
            [false, t('noImage'), Package],
          ] as const
        ).map(([value, label, FilterIcon]) => (
          <button
            key={label}
            type="button"
            aria-pressed={hasImageFilter === value}
            onClick={() => toggleImageFilter(value)}
            className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Badge
              variant={hasImageFilter === value ? 'default' : 'outline'}
              className="h-8 gap-1.5 px-3 text-sm font-medium"
            >
              <FilterIcon className="size-4" />
              {label}
            </Badge>
          </button>
        ))}
      </div>

      <div className={cn('relative rounded-lg border', isLoading && 'opacity-70')}>
        <Table>
          <TableHeader className="bg-card">
            <TableRow>
              {sortableHead('name', t('name'))}
              {tableColumns.map((f) => sortableHead(f.key, localized(f.label, i18n.language)))}
              <TableHead className="w-24">
                <span className="sr-only">{t('admin.actions')}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && !isLoading && (
              <TableRow>
                <TableCell
                  colSpan={tableColumns.length + 2}
                  className="py-10 text-center text-muted-foreground"
                >
                  {t('admin.noItems')}
                </TableCell>
              </TableRow>
            )}
            {items.map((item) => {
              const itemName = String(
                getFieldValue(item, 'name') || t('admin.itemNumber', { id: item.id }),
              );
              return (
                <TableRow key={item.id}>
                  <TableCell className="min-w-[220px]">
                    <div className="flex items-center gap-3">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={itemName}
                          className="size-10 rounded-lg object-cover"
                        />
                      ) : (
                        <TypeIcon icon={schema?.icon} color={schema?.color} tile />
                      )}
                      <span className="font-medium">{itemName}</span>
                    </div>
                  </TableCell>
                  {tableColumns.map((f) => (
                    <TableCell key={f.key}>
                      {formatCellValue(f, getFieldValue(item, f.key))}
                    </TableCell>
                  ))}
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" className="size-8" asChild>
                        <Link
                          to="/items/$itemType/$id"
                          params={{ itemType, id: String(item.id) }}
                          aria-label={t('admin.viewNamed', { name: itemName })}
                          title={t('admin.view')}
                        >
                          <Eye />
                        </Link>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-destructive"
                        asChild
                      >
                        <Link
                          to="/items/$itemType/$id/delete"
                          params={{ itemType, id: String(item.id) }}
                          aria-label={t('admin.deleteNamed', { name: itemName })}
                          title={t('delete')}
                        >
                          <Trash2 />
                        </Link>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {isLoading && <Spinner className="absolute top-3 right-3" />}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {t('admin.showing', {
            shown: items.length,
            total,
            name: schema && localized(schema.plural_name, i18n.language).toLowerCase(),
          })}
        </p>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">{t('admin.rowsPerPage')}</span>
          <Select
            value={String(pageSize)}
            onValueChange={(v) => {
              setPageSize(Number(v));
              setPage(1);
            }}
          >
            <SelectTrigger className="h-9 w-20" aria-label={t('admin.rowsPerPage')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZES.map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-muted-foreground">
            {t('admin.pageOf', { page, pages: pageCount })}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="size-9"
            aria-label={t('admin.previousPage')}
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-9"
            aria-label={t('admin.nextPage')}
            disabled={page >= pageCount}
            onClick={() => setPage((p) => p + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
    </div>
  );
}
