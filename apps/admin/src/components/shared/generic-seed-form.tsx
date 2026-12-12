import type { components } from '@alacarte/api-client';
import { localized } from '@alacarte/domain';
import { Alert, AlertDescription, AlertTitle } from '@alacarte/ui/components/alert';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { Input } from '@alacarte/ui/components/input';
import { Label } from '@alacarte/ui/components/label';
import { Tabs, TabsList, TabsTrigger } from '@alacarte/ui/components/tabs';
import { useQueryClient } from '@tanstack/react-query';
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
import { useTranslation } from 'react-i18next';
import { $api, errorMessage } from '../../lib/api/client';
import { useSchema } from '../../lib/context/schema-context';
import { Spinner } from './spinner';

type Source = 'file' | 'url';

type SeedData = components['schemas']['SeedBody']['data'];

export function GenericSeedForm({ itemType }: { itemType: string }) {
  const { t, i18n } = useTranslation();
  const { schema, fields } = useSchema(itemType);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<Source>('file');
  const [url, setUrl] = useState('');
  const [urlError, setUrlError] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileData, setFileData] = useState<SeedData>(null);
  const [fileError, setFileError] = useState('');
  const [validated, setValidated] = useState(false);

  const path = { params: { path: { type: itemType } } };

  const validateMutation = $api.useMutation('post', '/admin/items/{type}/validate', {
    onSuccess: (data) => {
      if (data.valid !== false) setValidated(true);
    },
  });

  const seedMutation = $api.useMutation('post', '/admin/items/{type}/seed', {
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['get', '/api/items/{type}'] });
    },
  });

  if (!schema) return <p className="text-muted-foreground">{t('admin.schemaNotFound')}</p>;

  const plural = localized(schema.plural_name, i18n.language);
  const requiredFields = fields.filter((f) => f.required);
  const exampleJson = {
    items: [
      Object.fromEntries(
        requiredFields.map((f) => [
          f.key,
          // A select takes the slug of one of its options, not free text.
          f.options[0]?.value ??
            t('admin.exampleValue', { label: localized(f.label, i18n.language).toLowerCase() }),
        ]),
      ),
    ],
  };

  const handleValidateUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError('');
    setValidated(false);
    try {
      new URL(url);
    } catch {
      setUrlError(t('admin.invalidUrl'));
      return;
    }
    validateMutation.mutate({ ...path, body: { url } });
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
      setFileError(t('admin.selectJson'));
      return;
    }
    setFile(f);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        setFileData(JSON.parse(ev.target?.result as string));
      } catch {
        setFileError(t('admin.invalidJson'));
        setFileData(null);
      }
    };
    reader.readAsText(f);
  };

  const handleSeed = () => {
    seedMutation.mutate({ ...path, body: tab === 'url' ? { url } : { data: fileData } });
  };

  const validateButton = (
    <Button
      type="submit"
      variant="outline"
      size="lg"
      disabled={(tab === 'url' ? !url : !fileData) || validateMutation.isPending}
      onClick={
        tab === 'file'
          ? () => validateMutation.mutate({ ...path, body: { data: fileData } })
          : undefined
      }
    >
      {validateMutation.isPending ? <Spinner /> : <FileSearch />}
      {t('admin.validate')}
    </Button>
  );
  const importButton = (
    <Button type="button" size="lg" onClick={handleSeed} disabled={seedMutation.isPending}>
      {seedMutation.isPending ? <Spinner /> : <Upload />}
      {t('admin.importData')}
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button variant="ghost" asChild>
          <Link to="/items/$itemType" params={{ itemType }}>
            <ArrowLeft />
            {t('admin.backTo', { name: plural })}
          </Link>
        </Button>
      </div>
      <div>
        <h1 className="mb-1 text-2xl">{t('admin.seedTitle', { name: plural })}</h1>
        <p className="text-sm text-muted-foreground">{t('admin.seedSubtitle')}</p>
      </div>

      <div className="max-w-[720px]">
        <Card>
          <CardContent className="p-6">
            <h2 className="mb-4 text-base font-medium">{t('admin.bulkImport')}</h2>

            <Tabs value={tab} onValueChange={(v) => setTab(v as Source)} className="mb-6">
              <TabsList>
                <TabsTrigger value="file">
                  <FileUp />
                  {t('admin.uploadFile')}
                </TabsTrigger>
                <TabsTrigger value="url">
                  <LinkIcon />
                  {t('admin.fromUrl')}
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
                      {file ? t('admin.selectedFile', { name: file.name }) : t('admin.chooseJson')}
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
                  <Label htmlFor="seed-url">{t('admin.jsonUrl')}</Label>
                  <Input
                    id="seed-url"
                    placeholder={`https://example.com/${plural.toLowerCase()}.json`}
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
              <AlertTitle>{t('admin.expectedFormat')}</AlertTitle>
              <AlertDescription>
                <pre className="mt-2 w-full overflow-auto rounded-lg bg-muted p-3 font-mono text-xs text-foreground">
                  {JSON.stringify(exampleJson, null, 2)}
                </pre>
              </AlertDescription>
            </Alert>

            {validateMutation.isSuccess && !validateMutation.data?.valid && (
              <Alert variant="destructive" className="mt-4">
                <AlertTitle>{t('admin.validationFailed')}</AlertTitle>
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
                <AlertDescription>{t('admin.validationSuccess')}</AlertDescription>
              </Alert>
            )}

            {seedMutation.isSuccess && seedMutation.data && (
              <Alert className="mt-4">
                <CircleCheck />
                <AlertTitle>{t('admin.importSuccess')}</AlertTitle>
                <AlertDescription>
                  <ul className="mt-2 list-disc pl-4">
                    <li>{t('admin.seedAdded', { n: seedMutation.data.added })}</li>
                    <li>{t('admin.seedSkipped', { n: seedMutation.data.skipped })}</li>
                    {seedMutation.data.errors.length > 0 && (
                      <li>{t('admin.seedErrors', { n: seedMutation.data.errors.length })}</li>
                    )}
                  </ul>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="mt-2 -ml-3"
                    onClick={() => navigate({ to: '/items/$itemType', params: { itemType } })}
                  >
                    {t('admin.viewNamed', { name: plural })}
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            {validateMutation.isError && (
              <Alert variant="destructive" className="mt-4">
                <AlertDescription>{errorMessage(validateMutation.error)}</AlertDescription>
              </Alert>
            )}

            {seedMutation.isError && (
              <Alert variant="destructive" className="mt-4">
                <AlertDescription>{errorMessage(seedMutation.error)}</AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
