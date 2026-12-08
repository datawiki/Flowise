import { StatusCodes } from 'http-status-codes'

const findOneBy = jest.fn()
const decryptCredentialData = jest.fn()

jest.mock('openai', () => ({
    __esModule: true,
    default: class OpenAI {
        constructor() {
            throw new Error('OpenAI client should not be constructed for a foreign credential')
        }
    }
}))

jest.mock('flowise-components', () => ({
    getFileFromUpload: jest.fn(),
    removeSpecificFileFromUpload: jest.fn()
}))

jest.mock('../../utils/getRunningExpressApp', () => ({
    getRunningExpressApp: () => ({
        AppDataSource: {
            getRepository: () => ({ findOneBy })
        }
    })
}))

jest.mock('../../utils', () => ({
    decryptCredentialData: (...args: unknown[]) => decryptCredentialData(...args)
}))

import openaiAssistantsService from './index'

describe('openai assistant credential scope', () => {
    beforeEach(() => {
        jest.clearAllMocks()
        findOneBy.mockResolvedValue(null)
    })

    it('looks up the assistant credential inside the caller workspace and does not decrypt a miss', async () => {
        await expect(openaiAssistantsService.getAllOpenaiAssistants('cred-foreign', 'ws-1')).rejects.toMatchObject({
            statusCode: StatusCodes.INTERNAL_SERVER_ERROR
        })
        expect(findOneBy).toHaveBeenCalledWith({ id: 'cred-foreign', workspaceId: 'ws-1' })
        expect(decryptCredentialData).not.toHaveBeenCalled()
    })

    it('scopes a single assistant lookup and file upload to the caller workspace', async () => {
        await expect(openaiAssistantsService.getSingleOpenaiAssistant('cred-foreign', 'asst-1', 'ws-1')).rejects.toMatchObject({
            statusCode: StatusCodes.INTERNAL_SERVER_ERROR
        })
        await expect(openaiAssistantsService.uploadFilesToAssistant('cred-foreign', [], 'ws-1')).rejects.toMatchObject({
            statusCode: StatusCodes.NOT_FOUND
        })
        expect(findOneBy).toHaveBeenCalledWith({ id: 'cred-foreign', workspaceId: 'ws-1' })
        expect(decryptCredentialData).not.toHaveBeenCalled()
    })
})
