import { StatusCodes } from 'http-status-codes'
import { InternalFlowiseError } from '../../errors/internalFlowiseError'

const assertCredentialInWorkspace = jest.fn()
const save = jest.fn()

jest.mock('flowise-components', () => ({
    EvaluationRunner: jest.fn()
}))

jest.mock('../credentials', () => ({
    __esModule: true,
    default: {
        assertCredentialInWorkspace: (...args: unknown[]) => assertCredentialInWorkspace(...args)
    }
}))

jest.mock('../evaluator', () => ({ __esModule: true, default: {} }))
jest.mock('./CostCalculator', () => ({ calculateCost: jest.fn(), formatCost: jest.fn() }))
jest.mock('./EvaluatorRunner', () => ({ runAdditionalEvaluators: jest.fn() }))
jest.mock('./LLMEvaluationRunner', () => ({ LLMEvaluationRunner: class LLMEvaluationRunner {} }))
jest.mock('../../utils', () => ({ getAppVersion: jest.fn() }))

jest.mock('../../utils/getRunningExpressApp', () => ({
    getRunningExpressApp: () => ({
        AppDataSource: {
            getRepository: () => ({
                create: (row: unknown) => ({ ...(row as object) }),
                save
            })
        },
        telemetry: { sendTelemetry: jest.fn() }
    })
}))

import evaluationsService from './index'

const llmBody = {
    evaluationType: 'llm',
    credentialId: 'cred-foreign',
    chatflowType: '[]',
    selectedSimpleEvaluators: '[]',
    selectedLLMEvaluators: '[]',
    chatflowId: '[]',
    datasetId: 'dataset-1',
    llm: 'OpenAI',
    model: 'gpt-4o-mini'
}

describe('createEvaluation credential scope', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    it('does not save an evaluation when the LLM credential is outside the workspace', async () => {
        assertCredentialInWorkspace.mockRejectedValue(new InternalFlowiseError(StatusCodes.NOT_FOUND, 'Credential cred-foreign not found'))
        await expect(evaluationsService.createEvaluation(llmBody, 'http://localhost', 'org-1', 'ws-1')).rejects.toMatchObject({
            statusCode: StatusCodes.NOT_FOUND
        })
        expect(assertCredentialInWorkspace).toHaveBeenCalledWith('cred-foreign', 'ws-1')
        expect(save).not.toHaveBeenCalled()
    })
})
