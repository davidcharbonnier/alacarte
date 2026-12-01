import type { components } from '@alacarte/api-client';
import type { SchemaField } from '@alacarte/domain';
import { createContext, type ReactNode, useContext } from 'react';
import { $api } from '../api/client';

type SchemaSummary = components['schemas']['SchemaSummary'];

interface SchemaContextValue {
  schemas: SchemaSummary[];
  isLoading: boolean;
  error: unknown;
  getSchema: (type: string) => SchemaSummary | undefined;
  getFields: (type: string) => SchemaField[];
  refetchSchemas: () => void;
}

const SchemaContext = createContext<SchemaContextValue | null>(null);

export function SchemaProvider({ children }: { children: ReactNode }) {
  const { data, isLoading, error, refetch } = $api.useQuery('get', '/api/schemas', undefined, {
    staleTime: 5 * 60 * 1000,
  });
  // `schemas` is null when there is none to list
  const schemas = data?.schemas ?? [];

  const value: SchemaContextValue = {
    schemas,
    isLoading,
    error,
    getSchema: (type: string) => schemas.find((s) => s.name === type),
    getFields: (type: string) => schemas.find((s) => s.name === type)?.fields || [],
    refetchSchemas: refetch,
  };

  return <SchemaContext.Provider value={value}>{children}</SchemaContext.Provider>;
}

export function useSchemaContext() {
  const ctx = useContext(SchemaContext);
  if (!ctx) throw new Error('useSchemaContext must be used within SchemaProvider');
  return ctx;
}

export function useSchema(itemType: string) {
  const { getSchema, getFields, isLoading, error } = useSchemaContext();
  return {
    schema: getSchema(itemType),
    fields: getFields(itemType),
    isLoading,
    error,
  };
}
