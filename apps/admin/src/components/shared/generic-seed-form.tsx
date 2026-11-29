import { Alert, AlertDescription, AlertTitle } from '@alacarte/ui/components/alert';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { Input } from '@alacarte/ui/components/input';
import { Label } from '@alacarte/ui/components/label';
import { Tabs, TabsList, TabsTrigger } from '@alacarte/ui/components/tabs';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeft,
  CircleCheck,
  FileSearch,
  FileUp,
  Link as LinkIcon,
  TriangleAlert,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import { apiClient } from '../../lib/api/client';
import { useSchema } from '../../lib/context/schema-context';
import { Spinner } from './spinner';

type Source = 'file' | 'url';

interface ValidateResponse {
  valid: boolean;
  errors: string[];
}

interface SeedResponse {
  added: number;
  skipped: number;
  errors: string[];
}

export function GenericSeedForm({ itemType }: { itemType: string }) {
  const { schema, fields } = useSchema(itemType);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<Source>('file');
  const [url, setUrl] = useState('');
  const [urlError, setUrlError] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileData, setFileData] = useState<any>(null);
  const [fileError, setFileError] = useState('');
  const [validated, setValidated] = useState(false);

  const validateMutation = useMutation({
    mutationFn: async (payload: { url?: string; data?: any }): Promise<ValidateResponse> => {
      const body = payload.url ? { url: payload.url } : { data: payload.data };
      return apiClient.post<ValidateResponse>(`/admin/items/${itemType}/validate`, body);
    },
    onSuccess: (data) => {
      if (data.valid !== false) setValidated(true);
    },
  });

  const seedMutation = useMutation({
    mutationFn: async (payload: { url?: string; data?: any }): Promise<SeedResponse> => {
      const body = payload.url ? { url: payload.url } : { data: payload.data };
      return apiClient.post<SeedResponse>(`/admin/items/${itemType}/seed`, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['items', itemType, 'list'] });
    },
  });

  if (!schema) return <p className="text-muted-foreground">Schema not found</p>;

  const requiredFields = fields.filter((f) => f.required);
  const exampleJson = {
    items: [
      Object.fromEntries(requiredFields.map((f) => [f.key, `Example ${f.label.toLowerCase()}`])),
    ],
  };

  const handleValidateUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError('');
    setValidated(false);
    try {
      new URL(url);
    } catch {
      setUrlError('Please enter a valid URL');
      return;
    }
    validateMutation.mutate({ url });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    setValidated(false);
    setFileError('');
    if (!f) {
      setFile(null);
      setFileData(null);
      return;
    }
    if (!f.name.endsWith('.json')) {
      setFileError('Please select a JSON file');
      return;
    }
    setFile(f);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        setFileData(JSON.parse(ev.target?.result as string));
      } catch {
        setFileError('Invalid JSON file format');
        setFileData(null);
      }
    };
    reader.readAsText(f);
  };

  const handleSeed = () => {
    seedMutation.mutate(tab === 'url' ? { url } : { data: fileData });
  };

  const validateButton = (
    <Button
      type="submit"
      variant="outline"
      size="lg"
      disabled={(tab === 'url' ? !url : !fileData) || validateMutation.isPending}
      onClick={tab === 'file' ? () => validateMutation.mutate({ data: fileData }) : undefined}
    >
      {validateMutation.isPending ? <Spinner /> : <FileSearch />}
      Validate
    </Button>
  );
  const importButton = (
    <Button type="button" size="lg" onClick={handleSeed} disabled={seedMutation.isPending}>
      {seedMutation.isPending ? <Spinner /> : <Upload />}
      Import data
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button variant="ghost" asChild>
          <Link to="/items/$itemType" params={{ itemType }}>
            <ArrowLeft />
            Back to {schema.plural_name}
          </Link>
        </Button>
      </div>
      <div>
        <h1 className="mb-1 text-2xl">Seed {schema.plural_name} data</h1>
        <p className="text-sm text-muted-foreground">Bulk import from a JSON file or remote URL</p>
      </div>

      <div className="max-w-[720px]">
        <Card>
          <CardContent className="p-6">
            <h2 className="mb-4 text-base font-medium">Bulk import</h2>

            <Tabs value={tab} onValueChange={(v) => setTab(v as Source)} className="mb-6">
              <TabsList>
                <TabsTrigger value="file">
                  <FileUp />
                  Upload file
                </TabsTrigger>
                <TabsTrigger value="url">
                  <LinkIcon />
                  From URL
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {tab === 'file' ? (
              <div className="flex flex-col gap-4">
                <div>
                  <Button
                    variant="outline"
                    size="lg"
                    className="w-full has-focus-visible:ring-2 has-focus-visible:ring-ring"
                    asChild
                  >
                    <label>
                      {file ? `Selected: ${file.name}` : 'Choose JSON file'}
                      <input
                        type="file"
                        accept=".json"
                        className="sr-only"
                        onChange={handleFileChange}
                      />
                    </label>
                  </Button>
                  {fileError && <p className="mt-2 text-xs text-destructive">{fileError}</p>}
                </div>
                {validated ? importButton : validateButton}
              </div>
            ) : (
              <form className="flex flex-col gap-4" onSubmit={handleValidateUrl}>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="seed-url">JSON file URL</Label>
                  <Input
                    id="seed-url"
                    placeholder={`https://example.com/${schema.plural_name.toLowerCase()}.json`}
                    value={url}
                    onChange={(e) => {
                      setUrl(e.target.value);
                      setValidated(false);
                      setUrlError('');
                    }}
                    aria-invalid={!!urlError}
                  />
                  {urlError && <p className="text-xs text-destructive">{urlError}</p>}
                </div>
                {validated ? importButton : validateButton}
              </form>
            )}

            <Alert className="mt-6">
              <TriangleAlert />
              <AlertTitle>Expected JSON format</AlertTitle>
              <AlertDescription>
                <pre className="mt-2 w-full overflow-auto rounded-lg bg-muted p-3 font-mono text-xs text-foreground">
                  {JSON.stringify(exampleJson, null, 2)}
                </pre>
              </AlertDescription>
            </Alert>

            {validateMutation.isSuccess && !validateMutation.data?.valid && (
              <Alert variant="destructive" className="mt-4">
                <AlertTitle>Validation failed</AlertTitle>
                <AlertDescription>
                  <ul className="mt-2 list-disc pl-4">
                    {validateMutation.data.errors.map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            {validated && !seedMutation.isSuccess && (
              <Alert className="mt-4">
                <CircleCheck />
                <AlertDescription>Validation successful. Click Import to proceed.</AlertDescription>
              </Alert>
            )}

            {seedMutation.isSuccess && seedMutation.data && (
              <Alert className="mt-4">
                <CircleCheck />
                <AlertTitle>Import successful</AlertTitle>
                <AlertDescription>
                  <ul className="mt-2 list-disc pl-4">
                    <li>Added: {seedMutation.data.added}</li>
                    <li>Skipped: {seedMutation.data.skipped}</li>
                    {seedMutation.data.errors.length > 0 && (
                      <li>Errors: {seedMutation.data.errors.length}</li>
                    )}
                  </ul>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="mt-2 -ml-3"
                    onClick={() => navigate({ to: '/items/$itemType', params: { itemType } })}
                  >
                    View {schema.plural_name}
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            {validateMutation.isError && (
              <Alert variant="destructive" className="mt-4">
                <AlertDescription>
                  {(validateMutation.error as Error).message || 'Validation failed'}
                </AlertDescription>
              </Alert>
            )}

            {seedMutation.isError && (
              <Alert variant="destructive" className="mt-4">
                <AlertDescription>
                  {(seedMutation.error as Error).message || 'Import failed'}
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
