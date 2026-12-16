import { Hono } from 'hono';
import type { IPortfolioRepository } from '@limn/db';
import { BookingCreateSchema } from '@limn/core';

export function createBookRoutes(repo: IPortfolioRepository) {
  const router = new Hono();

  // Create booking request (§6.1, §6.2, UX-11)
  router.post('/', async (c) => {
    const body = await c.req.json();
    const parsed = BookingCreateSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid booking request', details: parsed.error.issues }, 400);
    }

    const { topic, visitor_name, visitor_contact, facets, preferred_time, notes } = parsed.data;

    const booking = await repo.saveBooking({
      topic,
      visitor_name: visitor_name || null,
      visitor_contact,
      facets: facets || {},
      preferred_time: preferred_time || null,
      notes: notes || null,
      status: 'pending',
    });

    return c.json(
      {
        success: true,
        booking,
        message: 'Consultation request received. The owner will reach out within 24 hours.',
      },
      201
    );
  });

  // List bookings (Admin/internal query)
  router.get('/', async (c) => {
    const status = c.req.query('status') || undefined;
    const bookings = await repo.getBookings(status);
    return c.json({ bookings });
  });

  // Update booking status (WP-17.6, UX-07, UX-19)
  router.patch('/:id', async (c) => {
    const id = c.req.param('id');
    const body = await c.req.json().catch(() => ({}));
    const status = String(body.status || '').trim();
    if (!['pending', 'confirmed', 'declined', 'cancelled'].includes(status)) {
      return c.json({ error: 'Invalid status: must be pending, confirmed, declined, or cancelled' }, 400);
    }
    const booking = await repo.getBooking(id);
    if (!booking) return c.json({ error: 'Booking not found' }, 404);
    const history: Array<{ status: string; at: string }> = Array.isArray((booking as any).status_history)
      ? (booking as any).status_history
      : [{ status: String(booking.status || 'pending'), at: String((booking as any).created_at || new Date().toISOString()) }];
    history.push({ status, at: new Date().toISOString() });
    (booking as any).status = status;
    (booking as any).status_history = history;
    return c.json({ updated: true, booking });
  });

  return router;
}
