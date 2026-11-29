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
import { cn } from '@alacarte/ui/lib/utils';
import { useQuery } from '@tanstack/react-query';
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
import { dynamicItemApi } from '../../lib/api/schema-api';
import { useSchema } from '../../lib/context/schema-context';
import { resolveIcon } from '../../lib/icons/icon-registry';
import type { SchemaField } from '../../lib/types/schema';
import { Spinner } from './spinner';

const PAGE_SIZES = [10, 20, 50];

function getFieldValue(item: any, fieldKey: string): any {
  if (fieldKey === 'image_url') return item.image_url;
  if (fieldKey === 'id') return item.id;
  if (fieldKey === 'name') return item.name ?? item.field_values?.name;
  return item.field_values?.[fieldKey];
}

function formatCellValue(field: SchemaField | undefined, value: any) {
  if (value === null || value === undefined || value === '') return '—';
  if (field?.field_type === 'checkbox') return value ? 'Yes' : 'No';
  if (field?.field_type === 'select' || field?.field_type === 'enum') {
    const option = field.options?.find((o) => o.value === value);
    return option?.label || value;
  }
  return value.toString();
}

export function GenericItemTable({ itemType }: { itemType: string }) {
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

  const { data, isLoading: itemsLoading } = useQuery({
    queryKey: [
      'items',
      itemType,
      'list',
      page,
      pageSize,
      debouncedSearch,
      hasImageFilter,
      sortParam,
    ],
    queryFn: () =>
      dynamicItemApi.list(itemType, {
        page,
        page_size: pageSize,
        search: debouncedSearch || undefined,
        has_image: hasImageFilter,
        sort: sortParam,
      }),
    // ponytail: keep the previous page's data visible while the next page loads.
    placeholderData: (prev) => prev,
  });

  const items = data?.items || [];
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const isLoading = schemaLoading || itemsLoading;
  const Icon = resolveIcon(schema?.icon);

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
            aria-label="Search"
            placeholder={`Search ${schema?.plural_name?.toLowerCase() || 'items'}`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {(
          [
            [true, 'Has image', Image],
            [false, 'No image', Package],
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
              {sortableHead('name', 'Name')}
              {tableColumns.map((f) => sortableHead(f.key, f.label))}
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && !isLoading && (
              <TableRow>
                <TableCell
                  colSpan={tableColumns.length + 2}
                  className="py-10 text-center text-muted-foreground"
                >
                  No items found
                </TableCell>
              </TableRow>
            )}
            {items.map((item: any) => {
              const itemName = getFieldValue(item, 'name') || `Item #${item.id}`;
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
                        <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                          <Icon className="size-5" />
                        </div>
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
                          aria-label={`View ${itemName}`}
                          title="View"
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
                          aria-label={`Delete ${itemName}`}
                          title="Delete"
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
          Showing {items.length} of {total} {schema?.plural_name?.toLowerCase()}
        </p>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">Rows per page</span>
          <Select
            value={String(pageSize)}
            onValueChange={(v) => {
              setPageSize(Number(v));
              setPage(1);
            }}
          >
            <SelectTrigger className="h-9 w-20" aria-label="Rows per page">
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
            Page {page} of {pageCount}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="size-9"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-9"
            aria-label="Next page"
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
