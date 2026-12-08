import { InternalFlowiseError } from '../errors/internalFlowiseError'
import { StatusCodes } from 'http-status-codes'
import { DataSource } from 'typeorm'
import { IComponentNodes } from '../Interface'

export const executeCustomNodeFunction = async (_args: {
    appDataSource: DataSource
    componentNodes: IComponentNodes
    data: any
    workspaceId?: string
    orgId?: string
    canViewVariables?: boolean
}) => {
    void _args
    throw new InternalFlowiseError(StatusCodes.NOT_FOUND, 'Custom functions are disabled')
}
