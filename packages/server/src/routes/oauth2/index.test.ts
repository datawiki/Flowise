import { NextFunction, Request, Response } from 'express'
import { StatusCodes } from 'http-status-codes'
import { InternalFlowiseError } from '../../errors/internalFlowiseError'

const assertCredentialInWorkspace = jest.fn()
const decryptCredentialData = jest.fn()
const findOneBy = jest.fn()

jest.mock('../../utils/oauth2Security', () => ({
    extractOAuth2TokenFields: jest.fn(),
    validateOAuth2Url: jest.fn()
}))

jest.mock('../../enterprise/utils/tenantRequestGuards', () => ({
    getActiveWorkspaceIdForRequest: () => 'ws-1'
}))

jest.mock('../../services/credentials', () => ({
    __esModule: true,
    default: {
        assertCredentialInWorkspace: (...args: unknown[]) => assertCredentialInWorkspace(...args)
    }
}))

jest.mock('../../utils', () => ({
    decryptCredentialData: (...args: unknown[]) => decryptCredentialData(...args),
    encryptCredentialData: jest.fn()
}))

jest.mock('../../utils/getRunningExpressApp', () => ({
    getRunningExpressApp: () => ({
        AppDataSource: {
            getRepository: () => ({ findOneBy, update: jest.fn() })
        }
    })
}))

jest.mock('flowise-components', () => ({
    secureAxiosRequest: jest.fn()
}))

import oauth2Router from './index'

function dispatch(url: string) {
    return new Promise<{ statusCode: number; body?: unknown; error?: InternalFlowiseError }>((resolve) => {
        const req = {
            method: 'POST',
            url,
            user: {
                id: 'user-1',
                activeOrganizationId: 'org-1',
                activeWorkspaceId: 'ws-1',
                permissions: []
            }
        } as unknown as Request
        let statusCode = 200
        const res = {
            status(code: number) {
                statusCode = code
                return this
            },
            json(body: unknown) {
                resolve({ statusCode, body })
                return this
            },
            setHeader() {
                return this
            },
            send(body: unknown) {
                resolve({ statusCode, body })
                return this
            }
        } as unknown as Response
        oauth2Router.handle(req, res, ((error?: InternalFlowiseError) => {
            resolve({ statusCode: error?.statusCode ?? StatusCodes.INTERNAL_SERVER_ERROR, error })
        }) as NextFunction)
    })
}

describe('oauth2 token refresh credential scope', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    it('does not decrypt a credential outside the caller workspace', async () => {
        assertCredentialInWorkspace.mockRejectedValue(new InternalFlowiseError(StatusCodes.NOT_FOUND, 'Credential cred-foreign not found'))
        const result = await dispatch('/refresh/cred-foreign')
        expect(assertCredentialInWorkspace).toHaveBeenCalledWith('cred-foreign', 'ws-1')
        expect(findOneBy).not.toHaveBeenCalled()
        expect(decryptCredentialData).not.toHaveBeenCalled()
        expect(result.statusCode).toBe(StatusCodes.NOT_FOUND)
    })

    it('decrypts only after the credential is confirmed in the workspace', async () => {
        const order: string[] = []
        assertCredentialInWorkspace.mockImplementation(async () => {
            order.push('assert')
        })
        findOneBy.mockImplementation(async () => {
            order.push('load')
            return { id: 'cred-1', encryptedData: 'enc' }
        })
        decryptCredentialData.mockImplementation(async () => {
            order.push('decrypt')
            return {}
        })
        const result = await dispatch('/refresh/cred-1')
        expect(order).toEqual(['assert', 'load', 'decrypt'])
        expect(result.statusCode).toBe(StatusCodes.BAD_REQUEST)
    })
})
