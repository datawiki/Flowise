import { readFileSync } from 'fs'
import path from 'path'
import { NextFunction, Request, Response } from 'express'
import { checkAnyPermission, checkPermission } from './PermissionCheck'

function runGuard(guard: (req: Request, res: Response, next: NextFunction) => void, user: unknown) {
    const req = { user } as Request
    const result: { statusCode?: number; body?: unknown; next: boolean } = { next: false }
    const res = {
        status(code: number) {
            result.statusCode = code
            return this
        },
        json(body: unknown) {
            result.body = body
            return this
        }
    } as unknown as Response
    guard(req, res, () => {
        result.next = true
    })
    return result
}

describe('route permission guards', () => {
    it('rejects a signed-in user who lacks admin:queues', () => {
        const result = runGuard(checkPermission('admin:queues'), { permissions: ['chatflows:view'], isOrganizationAdmin: false })
        expect(result.next).toBe(false)
        expect(result.statusCode).toBe(403)
    })

    it('allows admin:queues and an organization admin', () => {
        expect(runGuard(checkPermission('admin:queues'), { permissions: ['admin:queues'], isOrganizationAdmin: false }).next).toBe(true)
        expect(runGuard(checkPermission('admin:queues'), { permissions: [], isOrganizationAdmin: true }).next).toBe(true)
    })

    it('rejects a user who has none of the listed flow permissions', () => {
        const result = runGuard(checkAnyPermission('chatflows:view,agentflows:view'), {
            permissions: ['credentials:view'],
            isOrganizationAdmin: false
        })
        expect(result.next).toBe(false)
        expect(result.statusCode).toBe(403)
    })

    it('allows the request when any listed permission is present', () => {
        const result = runGuard(checkAnyPermission('chatflows:view,agentflows:view'), {
            permissions: ['agentflows:view'],
            isOrganizationAdmin: false
        })
        expect(result.next).toBe(true)
    })

    it('mounts the BullMQ dashboard behind admin:queues', () => {
        const serverIndex = readFileSync(path.join(__dirname, '../../index.ts'), 'utf8')
        expect(serverIndex).toContain('verifyTokenForBullMQDashboard')
        expect(serverIndex).toContain("checkPermission('admin:queues')")
    })
})
