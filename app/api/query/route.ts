// =============================================================================
// API Route: /api/query — Main pipeline endpoint
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { processPipelineRequest } from '@/lib/pipeline/orchestrator';
import { logAuditRecord } from '@/lib/audit/auditLogger';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { query, use_case_id } = body;

    if (!query || typeof query !== 'string') {
      return NextResponse.json(
        { error: 'Missing or invalid "query" field' },
        { status: 400 }
      );
    }

    if (!use_case_id || typeof use_case_id !== 'string') {
      return NextResponse.json(
        { error: 'Missing or invalid "use_case_id" field' },
        { status: 400 }
      );
    }

    const validUseCases = ['hr_copilot', 'banking_bot', 'loan_decision'];
    if (!validUseCases.includes(use_case_id)) {
      return NextResponse.json(
        { error: `Invalid use_case_id. Must be one of: ${validUseCases.join(', ')}` },
        { status: 400 }
      );
    }

    // Run the full pipeline
    const result = await processPipelineRequest(query, use_case_id);

    // Log to audit database (Layer 6)
    try {
      await logAuditRecord(result);
    } catch (auditError) {
      console.error('Failed to write audit log:', auditError);
      // Don't fail the request if audit logging fails
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error('Pipeline error:', error);
    return NextResponse.json(
      { error: 'Internal pipeline error', details: String(error) },
      { status: 500 }
    );
  }
}
