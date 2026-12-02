export type EmailType = 'PROMOTIONAL' | 'COMPLAINT' | 'WISH' | 'OTHER'
export type EmailStatus =
  | 'RECEIVED'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'REPLIED'
  | 'IGNORED'
export type ApprovalDecision = 'APPROVED' | 'REJECTED'

export interface EmailSummary {
  thread_id: string
  sender: string
  subject: string
  email_type: EmailType | null
  status: EmailStatus
  created_at: string
  updated_at: string
}

export interface EmailDetail extends EmailSummary {
  reply_content: string | null
}

export interface EmailRequest {
  thread_id: string
  sender: string
  subject: string
  body: string
}

export interface EmailProcessResponse {
  thread_id: string
  email_type: EmailType | null
  status: EmailStatus
  reply_content: string | null
}

// approved_by is set by the server from the signed-in user.
export interface ApprovalRequest {
  decision: ApprovalDecision
  comment?: string | null
}

export interface GraphNode {
  id: string
  name: string
}

export interface GraphEdge {
  source: string
  target: string
  conditional: boolean
}

export interface GraphStructure {
  nodes: GraphNode[]
  edges: GraphEdge[]
}

export interface WorkflowTask {
  id: string
  name: string
  result: unknown
  error: string | null
  interrupts: unknown[]
}

export interface WorkflowCheckpoint {
  checkpoint_id: string | null
  parent_checkpoint_id: string | null
  step: number | null
  source: string | null
  created_at: string | null
  next: string[]
  tasks: WorkflowTask[]
  values: Record<string, unknown>
}

export interface WorkflowInterrupt {
  id: string
  value: unknown
}

export interface Workflow {
  thread_id: string
  status: EmailStatus
  has_checkpoints: boolean
  next: string[]
  paused_at: string[]
  interrupts: WorkflowInterrupt[]
  visited_nodes: string[]
  values: Record<string, unknown>
  history: WorkflowCheckpoint[]
}

export type SortField = 'created_at' | 'updated_at' | 'sender' | 'subject' | 'status' | 'email_type'
export type SortOrder = 'asc' | 'desc'

export interface EmailPage {
  items: EmailSummary[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

export interface SearchParams {
  page: number
  pageSize: number
  search?: string
  status?: EmailStatus | ''
  emailType?: EmailType | ''
  sender?: string
  subject?: string
  threadId?: string
  sortBy: SortField
  order: SortOrder
}
