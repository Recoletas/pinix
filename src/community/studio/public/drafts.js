import { sessionScope } from '../../shell/runtime/scope'
import { submissionStorage } from '../../../services/community/submissionStorage'

export const drafts = () => submissionStorage(sessionScope())
