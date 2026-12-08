import { NextFunction, Request, Response } from 'express'
import { StatusCodes } from 'http-status-codes'
import { InternalFlowiseError } from '../../errors/internalFlowiseError'

const getChatflowById = jest.fn()
const getDocumentStoreById = jest.fn()
const getAllUpsertHistory = jest.fn()
const patchDeleteUpsertHistory = jest.fn()

jest.mock('../../services/chatflows', () => ({
    __esModule: true,
    default: { getChatflowById: (...args: unknown[]) => getChatflowById(...args) }
}))

jest.mock('../../services/documentstore', () => ({
    __esModule: true,
    default: { getDocumentStoreById: (...args: unknown[]) => getDocumentStoreById(...args) }
}))

jest.mock('../../services/upsert-history', () => ({
    __esModule: true,
    default: {
        getAllUpsertHistory: (...args: unknown[]) => getAllUpsertHistory(...args),
        patchDeleteUpsertHistory: (...args: unknown[]) => patchDeleteUpsertHistory(...args)
    }
}))

import upsertHistoryController from './index'

function callGet(user: unknown, id?: string) {
    const req = { user, params: { id }, query: {} } as unknown as Request
    const res = { json: jest.fn() } as unknown as Response
    const next = jest.fn() as unknown as NextFunction
    return upsertHistoryController.getAllUpsertHistory(req, res, next).then(() => ({ res, next }))
}

describe('upsert history workspace check', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    it('does not read history when the request has no workspace', async () => {
        const { next } = await callGet(undefined, 'flow-1')
        expect(getAllUpsertHistory).not.toHaveBeenCalled()
        expect(next).toHaveBeenCalledWith(expect.any(InternalFlowiseError))
        expect((next as unknown as jest.Mock).mock.calls[0][0].statusCode).toBe(StatusCodes.NOT_FOUND)
    })

    it('does not read history for a flow or document store outside the workspace', async () => {
        getChatflowById.mockRejectedValue(new Error('missing'))
        getDocumentStoreById.mockRejectedValue(new Error('missing'))
        const { next } = await callGet({ activeWorkspaceId: 'ws-1' }, 'flow-other')
        expect(getChatflowById).toHaveBeenCalledWith('flow-other', 'ws-1')
        expect(getDocumentStoreById).toHaveBeenCalledWith('flow-other', 'ws-1')
        expect(getAllUpsertHistory).not.toHaveBeenCalled()
        expect((next as unknown as jest.Mock).mock.calls[0][0].statusCode).toBe(StatusCodes.NOT_FOUND)
    })

    it('reads history when the flow belongs to the workspace', async () => {
        getChatflowById.mockResolvedValue({ id: 'flow-1' })
        getAllUpsertHistory.mockResolvedValue([])
        const { res, next } = await callGet({ activeWorkspaceId: 'ws-1' }, 'flow-1')
        expect(getAllUpsertHistory).toHaveBeenCalledWith(undefined, 'flow-1', undefined, undefined)
        expect((res.json as jest.Mock).mock.calls[0][0]).toEqual([])
        expect(next).not.toHaveBeenCalled()
    })

    it('passes the caller workspace into history deletion', async () => {
        patchDeleteUpsertHistory.mockResolvedValue({ affected: 1 })
        const req = { user: { activeWorkspaceId: 'ws-1' }, body: { ids: ['h1'] } } as unknown as Request
        const res = { json: jest.fn() } as unknown as Response
        const next = jest.fn() as unknown as NextFunction
        await upsertHistoryController.patchDeleteUpsertHistory(req, res, next)
        expect(patchDeleteUpsertHistory).toHaveBeenCalledWith(['h1'], 'ws-1')
    })
})
