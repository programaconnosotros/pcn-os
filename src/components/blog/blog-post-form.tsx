'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Info } from 'lucide-react';
import { toast } from 'sonner';
import { createBlogPost, updateBlogPost } from '@/actions/blog/blog-posts';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { TabBrackets, tabsListClassName, tabsTriggerClassName } from '@/components/ui/tab-styles';
import { Markdown } from '@/lib/markdown';
import { actionErrorMessage } from '@/lib/rate-limit-messages';
import {
  MAX_BLOG_TAGS,
  blogPostFormSchema,
  estimateReadingMinutes,
  parseBlogTags,
  type BlogPostFormData,
  type BlogPostFormValues,
} from '@/schemas/blog-schema';

interface BlogPostFormProps {
  isAdmin: boolean;
  post?: {
    id: string;
    slug: string;
    title: string;
    summary: string;
    content: string;
    tags: string[];
    coverImageUrl: string | null;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
  };
}

// Formulario para escribir o editar un artículo del blog con vista previa en markdown.
export function BlogPostForm({ isAdmin, post }: BlogPostFormProps) {
  const router = useRouter();
  const [tab, setTab] = useState<'escribir' | 'vista-previa'>('escribir');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<BlogPostFormValues, unknown, BlogPostFormData>({
    resolver: zodResolver(blogPostFormSchema),
    defaultValues: {
      title: post?.title ?? '',
      summary: post?.summary ?? '',
      content: post?.content ?? '',
      tagsInput: post?.tags.join(', ') ?? '',
      coverImageUrl: post?.coverImageUrl ?? '',
    },
  });

  const content = form.watch('content') ?? '';
  const tagsInput = form.watch('tagsInput') ?? '';
  const previewTags = useMemo(() => parseBlogTags(tagsInput), [tagsInput]);
  const readingMinutes = useMemo(() => estimateReadingMinutes(content), [content]);

  const onSubmit = async (values: BlogPostFormData) => {
    setIsSubmitting(true);
    try {
      const payload = {
        title: values.title,
        summary: values.summary,
        content: values.content,
        tags: parseBlogTags(values.tagsInput),
        coverImageUrl: values.coverImageUrl ?? null,
      };

      if (post) {
        const result = await updateBlogPost(post.id, payload);
        if (!result.success) {
          toast.error(result.error);
          setIsSubmitting(false);
          return;
        }
        toast.success(
          !isAdmin && post.status !== 'PENDING'
            ? 'Cambios guardados. El artículo volvió a revisión de un admin.'
            : 'Artículo actualizado',
        );
        router.push(result.status === 'APPROVED' ? `/blog/${result.slug}` : '/blog/mis-articulos');
        router.refresh();
      } else {
        const result = await createBlogPost(payload);
        if (!result.success) {
          toast.error(result.error);
          setIsSubmitting(false);
          return;
        }
        if (result.status === 'APPROVED') {
          toast.success('Artículo publicado en el blog');
          router.push(`/blog/${result.slug}`);
        } else {
          toast.success('Artículo enviado. Quedó pendiente de aprobación de un admin.');
          router.push('/blog/mis-articulos');
        }
        router.refresh();
      }
    } catch (error) {
      toast.error(actionErrorMessage(error, 'No se pudo guardar el artículo'));
      setIsSubmitting(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="mb-14 flex flex-col gap-5">
        {!isAdmin && (
          <div className="flex items-start gap-2.5 border border-pcnGreen-200 bg-pcnGreen/[0.04] p-3 font-mono text-xs text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0 text-pcnGreen" />
            <p>
              {post?.status === 'APPROVED'
                ? 'Como este artículo ya está publicado, si guardás cambios volverá a revisión de un admin antes de seguir visible en /blog.'
                : 'Cualquiera puede enviar artículos al blog. Antes de publicarse y compartirse en redes, un admin lo revisa y aprueba.'}
            </p>
          </div>
        )}

        <FormField
          control={form.control}
          name="title"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Título</FormLabel>
              <FormControl>
                <Input
                  placeholder="Ej: Cómo migramos nuestra API sin bajar el servicio"
                  maxLength={120}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="summary"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Resumen</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="Una breve descripción (aparece en el listado de /blog y al compartir el link en redes)."
                  className="min-h-20"
                  maxLength={280}
                  {...field}
                />
              </FormControl>
              <FormDescription className="font-mono text-[11px]">
                {(field.value ?? '').length}/280 caracteres
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="tagsInput"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Etiquetas (opcional)</FormLabel>
                <FormControl>
                  <Input placeholder="nextjs, postgres, carrera" maxLength={200} {...field} />
                </FormControl>
                <FormDescription className="font-mono text-[11px]">
                  Separadas por coma (hasta {MAX_BLOG_TAGS}).
                  {previewTags.length > 0 &&
                    ` Preview: ${previewTags.map((t) => `#${t}`).join(' ')}`}
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="coverImageUrl"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Imagen de portada (opcional)</FormLabel>
                <FormControl>
                  <Input
                    type="url"
                    placeholder="https://..."
                    maxLength={2048}
                    {...field}
                    value={field.value ?? ''}
                  />
                </FormControl>
                <FormDescription className="font-mono text-[11px]">
                  URL https de la imagen que encabeza el artículo.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="content"
          render={({ field }) => (
            <FormItem>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <FormLabel>Contenido (Markdown)</FormLabel>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    ~{readingMinutes} min de lectura
                  </span>
                </div>
                <div role="tablist" aria-label="Modo del editor" className={tabsListClassName}>
                  {(['escribir', 'vista-previa'] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      role="tab"
                      aria-selected={tab === value}
                      data-state={tab === value ? 'active' : 'inactive'}
                      onClick={() => setTab(value)}
                      className={tabsTriggerClassName}
                    >
                      <TabBrackets>{value}</TabBrackets>
                    </button>
                  ))}
                </div>
              </div>
              {tab === 'escribir' ? (
                <FormControl>
                  <Textarea
                    aria-label="Contenido"
                    placeholder={
                      '## Introducción\n\nContá tu experiencia, aprendizajes o guía paso a paso.\n\nAdmite markdown: # títulos, **negrita**, _cursiva_, `código`, listas, > citas, enlaces [texto](https://...) y bloques ```ts.'
                    }
                    className="min-h-80 font-mono text-xs leading-relaxed"
                    {...field}
                  />
                </FormControl>
              ) : (
                <div className="min-h-80 border border-pcnGreen-200 p-4">
                  {content.trim() ? (
                    <Markdown content={content} />
                  ) : (
                    <p className="font-mono text-xs text-muted-foreground">Nada para mostrar.</p>
                  )}
                </div>
              )}
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => router.back()}>
            cancelar();
          </Button>
          <Button
            type="submit"
            variant="pcn"
            size="sm"
            loading={isSubmitting}
            loadingText={post ? 'guardando...' : isAdmin ? 'publicando...' : 'enviando...'}
          >
            {post ? 'guardarCambios();' : isAdmin ? 'publicarArticulo();' : 'enviarARevision();'}
          </Button>
        </div>
      </form>
    </Form>
  );
}
