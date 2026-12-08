const assertCredentialInWorkspace = jest.fn()
const getVoices = jest.fn()

jest.mock('flowise-components', () => ({
    getVoices: (...args: unknown[]) => getVoices(...args)
}))

jest.mock('../credentials', () => ({
    __esModule: true,
    default: {
        assertCredentialInWorkspace: (...args: unknown[]) => assertCredentialInWorkspace(...args)
    }
}))

jest.mock('../../utils/getRunningExpressApp', () => ({
    getRunningExpressApp: () => ({ AppDataSource: {} })
}))

jest.mock('../../utils', () => ({
    databaseEntities: {}
}))

import { StatusCodes } from 'http-status-codes'
import { InternalFlowiseError } from '../../errors/internalFlowiseError'
import textToSpeechService from './index'

describe('text to speech credential scope', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    it('does not load voices when the credential is outside the workspace', async () => {
        assertCredentialInWorkspace.mockRejectedValue(new InternalFlowiseError(StatusCodes.NOT_FOUND, 'Credential cred-foreign not found'))
        await expect(textToSpeechService.getVoices('openai', 'cred-foreign', 'ws-1')).rejects.toMatchObject({
            statusCode: StatusCodes.INTERNAL_SERVER_ERROR
        })
        expect(assertCredentialInWorkspace).toHaveBeenCalledWith('cred-foreign', 'ws-1')
        expect(getVoices).not.toHaveBeenCalled()
    })

    it('loads voices after the credential is confirmed in the workspace', async () => {
        assertCredentialInWorkspace.mockResolvedValue(undefined)
        getVoices.mockResolvedValue([{ id: 'alloy' }])
        await expect(textToSpeechService.getVoices('openai', 'cred-1', 'ws-1')).resolves.toEqual([{ id: 'alloy' }])
        expect(getVoices).toHaveBeenCalledWith('openai', 'cred-1', expect.any(Object))
    })
})
