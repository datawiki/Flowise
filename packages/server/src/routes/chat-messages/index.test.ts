import { NextFunction, Request, Response } from 'express'

const getAllChatMessages = jest.fn((_req: Request, res: Response) => res.status(200).json({ ok: true }))
const abortChatMessage = jest.fn((_req: Request, res: Response) => res.status(200).json({ ok: true }))
const removeAllChatMessages = jest.fn((_req: Request, res: Response) => res.status(200).json({ ok: true }))
const getAllInternalChatMessages = jest.fn((_req: Request, res: Response) => res.status(200).json({ ok: true }))

jest.mock('../../controllers/chat-messages', () => ({
    __esModule: true,
    default: {
        getAllChatMessages,
        abortChatMessage,
        removeAllChatMessages,
        getAllInternalChatMessages
    }
}))

import chatMessageRouter from './index'
import internalChatMessageRouter from '../internal-chat-messages'

function dispatch(router: { handle: Function }, method: string, url: string, permissions: string[]) {
    return new Promise<{ statusCode: number; next: boolean }>((resolve) => {
        const req = {
            method,
            url,
            user: { permissions, isOrganizationAdmin: false }
        } as unknown as Request
        let statusCode = 200
        const res = {
            status(code: number) {
                statusCode = code
                return this
            },
            json() {
                resolve({ statusCode, next: false })
                return this
            }
        } as unknown as Response
        router.handle(req, res, (() => resolve({ statusCode, next: true })) as NextFunction)
    })
}

describe('chat message route permissions', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    it('blocks chat history reads without a flow view permission', async () => {
        const result = await dispatch(chatMessageRouter, 'GET', '/flow-1', ['credentials:view'])
        expect(result.statusCode).toBe(403)
        expect(getAllChatMessages).not.toHaveBeenCalled()
    })

    it('allows chat history reads for chatflows:view', async () => {
        const result = await dispatch(chatMessageRouter, 'GET', '/flow-1', ['chatflows:view'])
        expect(result.statusCode).toBe(200)
        expect(getAllChatMessages).toHaveBeenCalled()
    })

    it('blocks chat history deletes without a delete permission', async () => {
        const result = await dispatch(chatMessageRouter, 'DELETE', '/flow-1', ['chatflows:view'])
        expect(result.statusCode).toBe(403)
        expect(removeAllChatMessages).not.toHaveBeenCalled()
    })

    it('allows chat history deletes for chatflows:delete', async () => {
        const result = await dispatch(chatMessageRouter, 'DELETE', '/flow-1', ['chatflows:delete'])
        expect(result.statusCode).toBe(200)
        expect(removeAllChatMessages).toHaveBeenCalled()
    })

    it('blocks internal chat history reads without a flow view permission', async () => {
        const result = await dispatch(internalChatMessageRouter, 'GET', '/flow-1', ['credentials:view'])
        expect(result.statusCode).toBe(403)
        expect(getAllInternalChatMessages).not.toHaveBeenCalled()
    })

    it('allows internal chat history reads for agentflows:view', async () => {
        const result = await dispatch(internalChatMessageRouter, 'GET', '/flow-1', ['agentflows:view'])
        expect(result.statusCode).toBe(200)
        expect(getAllInternalChatMessages).toHaveBeenCalled()
    })

    it('blocks abort without a flow edit permission', async () => {
        const result = await dispatch(chatMessageRouter, 'PUT', '/abort/flow-1/chat-1', ['chatflows:view'])
        expect(result.statusCode).toBe(403)
        expect(abortChatMessage).not.toHaveBeenCalled()
    })
})
