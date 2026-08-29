// =============================================================================
// API Route: /api/audit — Audit log queries and feedback
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { queryAuditRecords, updateFeedback, getDashboardStats } from '@/lib/audit/auditStore';
import { getCalibrationStats } from '@/lib/feedback/calibration';
import { FeedbackVerdict } from '@/types/sentinel';

/**
 * GET /api/audit — Fetch audit records with optional filters
 * Query params: use_case, risk_path, decision, search, limit, offset, stats, calibration
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    // Special endpoint: dashboard stats
    if (searchParams.get('stats') === 'true') {
      const stats = await getDashboardStats();
      return NextResponse.json(stats);
    }

    // Special endpoint: calibration stats
    if (searchParams.get('calibration') === 'true') {
      const calibration = await getCalibrationStats();
      return NextResponse.json(calibration);
    }

    // Regular audit log query
    const filters = {
      use_case: searchParams.get('use_case') || undefined,
      risk_path: searchParams.get('risk_path') || undefined,
      decision: searchParams.get('decision') || undefined,
      human_review_required: searchParams.get('review') === 'true' ? true : undefined,
      search: searchParams.get('search') || undefined,
      limit: parseInt(searchParams.get('limit') || '100'),
      offset: parseInt(searchParams.get('offset') || '0'),
    };

    const records = await queryAuditRecords(filters);
    return NextResponse.json(records);
  } catch (error) {
    console.error('Audit query error:', error);
    return NextResponse.json(
      { error: 'Failed to query audit records', details: String(error) },
      { status: 500 }
    );
  }
}

/**
 * POST /api/audit — Submit feedback on an audit record
 * Body: { id: string, verdict: 'true_positive' | 'false_positive' }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, verdict } = body;

    if (!id || typeof id !== 'string') {
      return NextResponse.json({ error: 'Missing "id" field' }, { status: 400 });
    }

    const validVerdicts: FeedbackVerdict[] = ['true_positive', 'false_positive'];
    if (!verdict || !validVerdicts.includes(verdict)) {
      return NextResponse.json(
        { error: `Invalid verdict. Must be one of: ${validVerdicts.join(', ')}` },
        { status: 400 }
      );
    }

    const updated = await updateFeedback(id, verdict);

    if (!updated) {
      return NextResponse.json({ error: 'Record not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, id, verdict });
  } catch (error) {
    console.error('Feedback update error:', error);
    return NextResponse.json(
      { error: 'Failed to update feedback', details: String(error) },
      { status: 500 }
    );
  }
}
