import { StatusCodes } from 'http-status-codes'

const historyFind = jest.fn()
const historyDelete = jest.fn()
const chatflowFind = jest.fn()
const docStoreFind = jest.fn()
const rollback = jest.fn()
const commit = jest.fn()

jest.mock('../../utils/getRunningExpressApp', () => ({
    getRunningExpressApp: () => ({
        AppDataSource: {
            createQueryRunner: () => ({
                connect: jest.fn(),
                startTransaction: jest.fn(),
                commitTransaction: commit,
                rollbackTransaction: rollback,
                release: jest.fn(),
                isReleased: false,
                isTransactionActive: true,
                manager: {
                    getRepository: (entity: { name: string }) => {
                        if (entity.name === 'UpsertHistory') return { find: historyFind, delete: historyDelete }
                        if (entity.name === 'ChatFlow') return { find: chatflowFind }
                        if (entity.name === 'DocumentStore') return { find: docStoreFind }
                        throw new Error(`Unexpected repository ${entity.name}`)
                    }
                }
            })
        }
    })
}))

import upsertHistoryService from './index'

describe('patchDeleteUpsertHistory', () => {
    beforeEach(() => {
        jest.clearAllMocks()
        historyFind.mockResolvedValue([{ id: 'h1', chatflowid: 'flow-other' }])
    })

    it('does not delete history tied to another workspace', async () => {
        chatflowFind.mockResolvedValue([])
        docStoreFind.mockResolvedValue([])
        await expect(upsertHistoryService.patchDeleteUpsertHistory(['h1'], 'ws-1')).rejects.toMatchObject({
            statusCode: StatusCodes.NOT_FOUND
        })
        expect(historyDelete).not.toHaveBeenCalled()
        expect(commit).not.toHaveBeenCalled()
        expect(rollback).toHaveBeenCalled()
    })

    it('deletes history when the flow belongs to the workspace', async () => {
        chatflowFind.mockResolvedValue([{ id: 'flow-1' }])
        historyFind.mockResolvedValue([{ id: 'h1', chatflowid: 'flow-1' }])
        historyDelete.mockResolvedValue({ affected: 1 })
        await expect(upsertHistoryService.patchDeleteUpsertHistory(['h1'], 'ws-1')).resolves.toEqual({ affected: 1 })
        expect(historyDelete).toHaveBeenCalled()
        expect(commit).toHaveBeenCalled()
        expect(rollback).not.toHaveBeenCalled()
    })
})
