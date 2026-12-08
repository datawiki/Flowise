import { StatusCodes } from 'http-status-codes'
import { InternalFlowiseError } from '../../errors/internalFlowiseError'

const credentialFindOneBy = jest.fn()
const sharedCount = jest.fn()

jest.mock('../../enterprise/services/workspace.service', () => ({
    WorkspaceService: class WorkspaceService {}
}))

jest.mock('../../utils/getRunningExpressApp', () => ({
    getRunningExpressApp: () => ({
        AppDataSource: {
            getRepository: (entity: { name: string }) => {
                if (entity.name === 'WorkspaceShared') {
                    return { count: sharedCount }
                }
                return { findOneBy: credentialFindOneBy }
            }
        }
    })
}))

jest.mock('../../utils', () => ({
    decryptCredentialData: jest.fn(),
    transformToCredentialEntity: jest.fn(),
    REDACTED_CREDENTIAL_VALUE: '[REDACTED]'
}))

import credentialsService from './index'

describe('assertCredentialInWorkspace', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    it('rejects a missing workspace before looking up the credential', async () => {
        await expect(credentialsService.assertCredentialInWorkspace('cred-1', undefined)).rejects.toMatchObject({
            statusCode: StatusCodes.BAD_REQUEST
        })
        expect(credentialFindOneBy).not.toHaveBeenCalled()
    })

    it('accepts a credential owned by the workspace', async () => {
        credentialFindOneBy.mockResolvedValue({ id: 'cred-1', workspaceId: 'ws-1' })
        await expect(credentialsService.assertCredentialInWorkspace('cred-1', 'ws-1')).resolves.toBeUndefined()
        expect(credentialFindOneBy).toHaveBeenCalledWith({ id: 'cred-1', workspaceId: 'ws-1' })
        expect(sharedCount).not.toHaveBeenCalled()
    })

    it('accepts a credential shared into the workspace', async () => {
        credentialFindOneBy.mockResolvedValue(null)
        sharedCount.mockResolvedValue(1)
        await expect(credentialsService.assertCredentialInWorkspace('cred-1', 'ws-1')).resolves.toBeUndefined()
        expect(sharedCount).toHaveBeenCalledWith({
            where: { workspaceId: 'ws-1', sharedItemId: 'cred-1', itemType: 'credential' }
        })
    })

    it('rejects a credential from another workspace', async () => {
        credentialFindOneBy.mockResolvedValue(null)
        sharedCount.mockResolvedValue(0)
        await expect(credentialsService.assertCredentialInWorkspace('cred-foreign', 'ws-1')).rejects.toBeInstanceOf(InternalFlowiseError)
        await expect(credentialsService.assertCredentialInWorkspace('cred-foreign', 'ws-1')).rejects.toMatchObject({
            statusCode: StatusCodes.NOT_FOUND
        })
    })
})
