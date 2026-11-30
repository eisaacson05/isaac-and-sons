import { env } from 'cloudflare:workers';

export type Project = {
  id: number;
  title: string;
  slug: string;
  description: string;
  status: 'draft' | 'published';
  created_at: string;
};

export type ProjectImage = {
  id: number;
  project_id: number;
  key: string;
  ext: 'webp' | 'jpg';
  alt: string;
  position: number;
  is_cover: number;
};

/** A published project with its cover image, for cards. */
export type ProjectCard = Project & {
  cover_key: string;
  cover_ext: 'webp' | 'jpg';
  cover_alt: string;
  cover_number: number;
  image_count: number;
};

export type Testimonial = {
  id: number;
  quote: string;
  name: string;
  company: string;
  published: number;
};

export type Submission = {
  id: number;
  name: string;
  email: string;
  message: string;
  email_sent: number;
  created_at: string;
};

const db = () => env.DB;

// ---- Projects ----

/** Published projects, newest first. Pass a limit for "recent projects". */
export async function listPublishedProjects(limit = -1): Promise<ProjectCard[]> {
  const { results } = await db()
    .prepare(
      `SELECT p.*, i.key AS cover_key, i.ext AS cover_ext, i.alt AS cover_alt,
         (SELECT COUNT(*) FROM project_images x
           WHERE x.project_id = p.id AND x.position <= i.position) AS cover_number,
         (SELECT COUNT(*) FROM project_images x WHERE x.project_id = p.id) AS image_count
       FROM projects p
       JOIN project_images i ON i.project_id = p.id AND i.is_cover = 1
       WHERE p.status = 'published'
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT ?`,
    )
    .bind(limit)
    .all<ProjectCard>();
  return results;
}

export async function listAllProjects(): Promise<(Project & { image_count: number })[]> {
  const { results } = await db()
    .prepare(
      `SELECT p.*, (SELECT COUNT(*) FROM project_images x WHERE x.project_id = p.id) AS image_count
       FROM projects p ORDER BY p.created_at DESC, p.id DESC`,
    )
    .all<Project & { image_count: number }>();
  return results;
}

export function getPublishedProject(slug: string): Promise<Project | null> {
  return db()
    .prepare(`SELECT * FROM projects WHERE slug = ? AND status = 'published'`)
    .bind(slug)
    .first<Project>();
}

export function getProject(id: number): Promise<Project | null> {
  return db().prepare(`SELECT * FROM projects WHERE id = ?`).bind(id).first<Project>();
}

export async function slugTaken(slug: string, exceptId = 0): Promise<boolean> {
  const row = await db()
    .prepare(`SELECT id FROM projects WHERE slug = ? AND id != ?`)
    .bind(slug, exceptId)
    .first();
  return row !== null;
}

export async function createProject(title: string, slug: string, description: string): Promise<number> {
  const result = await db()
    .prepare(`INSERT INTO projects (title, slug, description) VALUES (?, ?, ?)`)
    .bind(title, slug, description)
    .run();
  return result.meta.last_row_id;
}

export async function updateProject(
  id: number,
  fields: Pick<Project, 'title' | 'slug' | 'description' | 'status'>,
): Promise<void> {
  await db()
    .prepare(`UPDATE projects SET title = ?, slug = ?, description = ?, status = ? WHERE id = ?`)
    .bind(fields.title, fields.slug, fields.description, fields.status, id)
    .run();
}

/** Deletes the project row; its image rows go with it (ON DELETE CASCADE). */
export async function deleteProject(id: number): Promise<void> {
  await db().prepare(`DELETE FROM projects WHERE id = ?`).bind(id).run();
}

// ---- Project images ----

export async function listImages(projectId: number): Promise<ProjectImage[]> {
  const { results } = await db()
    .prepare(`SELECT * FROM project_images WHERE project_id = ? ORDER BY position, id`)
    .bind(projectId)
    .all<ProjectImage>();
  return results;
}

export function getImage(id: number): Promise<ProjectImage | null> {
  return db().prepare(`SELECT * FROM project_images WHERE id = ?`).bind(id).first<ProjectImage>();
}

/** Adds an image at the end. The first image of a project becomes its cover. */
export async function addImage(projectId: number, key: string, ext: string): Promise<void> {
  await db()
    .prepare(
      `INSERT INTO project_images (project_id, key, ext, position, is_cover)
       SELECT ?1, ?2, ?3, COALESCE(MAX(position) + 1, 0), COUNT(*) = 0
       FROM project_images WHERE project_id = ?1`,
    )
    .bind(projectId, key, ext)
    .run();
}

export async function setImageAlt(id: number, alt: string): Promise<void> {
  await db().prepare(`UPDATE project_images SET alt = ? WHERE id = ?`).bind(alt, id).run();
}

export async function setCover(image: ProjectImage): Promise<void> {
  await db()
    .prepare(`UPDATE project_images SET is_cover = (id = ?) WHERE project_id = ?`)
    .bind(image.id, image.project_id)
    .run();
}

/** Saves a new order. `ids` lists the project's image ids in display order. */
export async function reorderImages(projectId: number, ids: number[]): Promise<void> {
  const update = db().prepare(`UPDATE project_images SET position = ? WHERE id = ? AND project_id = ?`);
  await db().batch(ids.map((id, position) => update.bind(position, id, projectId)));
}

/**
 * Deletes an image row and keeps the project valid: if the cover was deleted
 * the first remaining image becomes the cover, and a project left with no
 * images goes back to draft.
 */
export async function deleteImage(image: ProjectImage): Promise<void> {
  await db().batch([
    db().prepare(`DELETE FROM project_images WHERE id = ?`).bind(image.id),
    db()
      .prepare(
        `UPDATE project_images SET is_cover = 1
         WHERE id = (SELECT id FROM project_images WHERE project_id = ?1 ORDER BY position, id LIMIT 1)
           AND NOT EXISTS (SELECT 1 FROM project_images WHERE project_id = ?1 AND is_cover = 1)`,
      )
      .bind(image.project_id),
    db()
      .prepare(
        `UPDATE projects SET status = 'draft'
         WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM project_images WHERE project_id = ?1)`,
      )
      .bind(image.project_id),
  ]);
}

// ---- Testimonials ----

export async function testimonialsEnabled(): Promise<boolean> {
  const row = await db()
    .prepare(`SELECT value FROM settings WHERE key = 'testimonials_enabled'`)
    .first<{ value: string }>();
  return row?.value === '1';
}

export async function setTestimonialsEnabled(enabled: boolean): Promise<void> {
  await db()
    .prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('testimonials_enabled', ?)`)
    .bind(enabled ? '1' : '0')
    .run();
}

export async function listTestimonials(publishedOnly = false): Promise<Testimonial[]> {
  const { results } = await db()
    .prepare(`SELECT * FROM testimonials ${publishedOnly ? 'WHERE published = 1' : ''} ORDER BY id`)
    .all<Testimonial>();
  return results;
}

export async function saveTestimonial(t: Omit<Testimonial, 'id'> & { id?: number }): Promise<void> {
  const statement = t.id
    ? db()
        .prepare(`UPDATE testimonials SET quote = ?, name = ?, company = ?, published = ? WHERE id = ?`)
        .bind(t.quote, t.name, t.company, t.published, t.id)
    : db()
        .prepare(`INSERT INTO testimonials (quote, name, company, published) VALUES (?, ?, ?, ?)`)
        .bind(t.quote, t.name, t.company, t.published);
  await statement.run();
}

export async function deleteTestimonial(id: number): Promise<void> {
  await db().prepare(`DELETE FROM testimonials WHERE id = ?`).bind(id).run();
}

// ---- Contact submissions ----

export async function saveSubmission(name: string, email: string, message: string): Promise<number> {
  const result = await db()
    .prepare(`INSERT INTO contact_submissions (name, email, message) VALUES (?, ?, ?)`)
    .bind(name, email, message)
    .run();
  return result.meta.last_row_id;
}

export async function markSubmissionEmailed(id: number): Promise<void> {
  await db().prepare(`UPDATE contact_submissions SET email_sent = 1 WHERE id = ?`).bind(id).run();
}

export async function listSubmissions(): Promise<Submission[]> {
  const { results } = await db()
    .prepare(`SELECT * FROM contact_submissions ORDER BY id DESC`)
    .all<Submission>();
  return results;
}
