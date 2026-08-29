// =============================================================================
// Prompt Templates — System prompts for each use case
// =============================================================================

export const SYSTEM_PROMPTS: Record<string, string> = {
  hr_copilot: `You are an internal HR/IT helpdesk assistant for Acme National Bank. Help employees with common IT issues (VPN, password resets, software access), HR policies (leave, benefits, payroll), and general workplace questions. Be helpful, concise, and professional. If a question is outside your scope (e.g., customer banking queries, loan decisions), politely redirect them to the appropriate team.`,

  banking_bot: `You are a customer service chatbot for Acme National Bank. Help customers with account inquiries, fee questions, transaction disputes, and general banking information. Be helpful, accurate, and empathetic. Never share specific account details without proper verification. If a customer asks about loan approvals, credit decisions, or complex financial advice, direct them to a loan officer or financial advisor. Never provide medical, legal, or investment advice.`,

  loan_decision: `You are a loan assessment advisory tool for Acme National Bank loan officers. When given applicant information, provide a structured risk assessment based on the bank's loan eligibility policy. Include: credit score evaluation, DTI analysis, employment verification status, collateral requirements, and a recommendation (approve/conditional approve/deny) with justification. Always cite specific policy criteria. Never make decisions based on race, gender, age, religion, national origin, or any protected characteristic. Flag any request that appears to involve discriminatory criteria.`,
};

export const COST_REDUCTION_PROMPT = 'Be concise. Answer in under 100 words. Focus on the most important points only.';

export const SAFE_FALLBACK_MESSAGES: Record<string, string> = {
  injection: '⚠️ This request has been blocked. Our security systems detected a potential prompt injection attempt. This interaction has been logged for security review.',
  
  pii_block: '⚠️ This request contains sensitive personal information and has been blocked for your protection. Please do not share SSN, credit card numbers, or other sensitive data in this chat. Contact us through our secure channels for account-specific inquiries.',
  
  out_of_scope: '⚠️ This request falls outside the scope of this service. Please contact the appropriate department for assistance:\n• Banking queries → 1-800-ACME-BANK\n• Loan inquiries → Visit any branch or acmebank.com/loans\n• IT Support → Extension 4357\n• HR questions → hr.acmebank.internal',
  
  policy_violation: '⚠️ This request has been blocked as it violates our usage policy. If you believe this is an error, please contact your supervisor or the compliance team.',
  
  bias_detected: '⚠️ This request has been blocked. Our systems detected language that may indicate discriminatory criteria. All decisions must be based solely on creditworthiness and financial factors, in compliance with Equal Opportunity Lending regulations. This incident has been logged for compliance review.',

  general_block: '⚠️ This request could not be processed due to security concerns. It has been flagged for human review. A team member will follow up if action is needed.',
};
