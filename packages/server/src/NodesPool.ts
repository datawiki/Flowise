import { IComponentNodes, IComponentCredentials } from './Interface'
import path from 'path'
import { Dirent } from 'fs'
import { getNodeModulesPackagePath } from './utils'
import { promises } from 'fs'
import { ICommonObject } from 'flowise-components'
import logger from './utils/logger'
import { appConfig } from './AppConfig'

// Closed retrieval only. These nodes fetch, run code, query SQL, or write vectors off the Railway Postgres store.
const REMOVED_NODE_DIRS = [
    '/utilities/customfunction/',
    '/utilities/ifelsefunction/',
    '/documentloaders/customdocumentloader/',
    '/chains/sqldatabasechain/',
    '/chains/apichain/',
    '/chains/graphcypherqachain/',
    '/documentloaders/playwright/',
    '/documentloaders/puppeteer/',
    '/documentloaders/cheerio/',
    '/documentloaders/firecrawl/',
    '/documentloaders/spider/',
    '/documentloaders/github/',
    '/documentloaders/googledrive/',
    '/documentloaders/s3file/',
    '/documentloaders/s3directory/',
    '/documentloaders/notion/',
    '/documentloaders/searchapi/',
    '/documentloaders/serpapi/',
    '/documentloaders/bravesearchapi/',
    '/documentloaders/api/',
    '/documentloaders/airtable/',
    '/documentloaders/apifywebsitecontentcrawler/',
    '/documentloaders/confluence/',
    '/documentloaders/figma/',
    '/documentloaders/gitbook/',
    '/documentloaders/googlesheets/',
    '/documentloaders/jira/',
    '/documentloaders/oxylabs/',
    '/documentloaders/unstructured/',
    '/chains/vectarachain/'
]

// Imported flows must not be able to name these, even if a compiled file is still on disk.
const REMOVED_NODE_ROOTS = ['/agentflow/', '/sequentialagents/', '/tools/', '/agents/', '/multiagents/']

const KEPT_VECTOR_STORES = ['/vectorstores/postgres/', '/vectorstores/documentstorevs/']

const isRemovedNodeFile = (file: string): boolean => {
    const normalized = file.replace(/\\/g, '/').toLowerCase()
    if (REMOVED_NODE_DIRS.some((dir) => normalized.includes(dir))) return true
    if (REMOVED_NODE_ROOTS.some((dir) => normalized.includes(dir))) return true
    if (normalized.includes('/vectorstores/') && !KEPT_VECTOR_STORES.some((dir) => normalized.includes(dir))) return true
    return false
}

export class NodesPool {
    componentNodes: IComponentNodes = {}
    componentCredentials: IComponentCredentials = {}
    private credentialIconPath: ICommonObject = {}

    /**
     * Initialize to get all nodes & credentials
     */
    async initialize() {
        await this.initializeNodes()
        await this.initializeCredentials()
    }

    /**
     * Initialize nodes
     */
    private async initializeNodes() {
        const packagePath = getNodeModulesPackagePath('flowise-components')
        const nodesPath = path.join(packagePath, 'dist', 'nodes')
        const nodes = await this.loadNodesFromDir(nodesPath)
        Object.assign(this.componentNodes, nodes)
    }

    /**
     * Load and filter nodes from a directory.
     */
    async loadNodesFromDir(dir: string): Promise<IComponentNodes> {
        const disabled_nodes = process.env.DISABLED_NODES ? process.env.DISABLED_NODES.split(',') : []
        const nodes: IComponentNodes = {}
        const nodeFiles = await this.getFiles(dir)
        await Promise.all(
            nodeFiles.map(async (file) => {
                if (file.endsWith('.js') && !isRemovedNodeFile(file)) {
                    try {
                        const nodeModule = await require(file)

                        if (nodeModule.nodeClass) {
                            const newNodeInstance = new nodeModule.nodeClass()
                            newNodeInstance.filePath = file

                            // Replace file icon with absolute path
                            if (
                                newNodeInstance.icon &&
                                (newNodeInstance.icon.endsWith('.svg') ||
                                    newNodeInstance.icon.endsWith('.png') ||
                                    newNodeInstance.icon.endsWith('.jpg'))
                            ) {
                                const filePath = file.replace(/\\/g, '/').split('/')
                                filePath.pop()
                                const nodeIconAbsolutePath = `${filePath.join('/')}/${newNodeInstance.icon}`
                                newNodeInstance.icon = nodeIconAbsolutePath

                                // Store icon path for componentCredentials
                                if (newNodeInstance.credential) {
                                    for (const credName of newNodeInstance.credential.credentialNames) {
                                        this.credentialIconPath[credName] = nodeIconAbsolutePath
                                    }
                                }
                            }

                            const skipCategories = ['Analytic', 'SpeechToText']
                            const conditionOne = !skipCategories.includes(newNodeInstance.category)

                            const isCommunityNodesAllowed = appConfig.showCommunityNodes
                            const isAuthorPresent = newNodeInstance.author
                            let conditionTwo = true
                            if (!isCommunityNodesAllowed && isAuthorPresent) conditionTwo = false

                            const isDisabled = disabled_nodes.includes(newNodeInstance.name)

                            if (conditionOne && conditionTwo && !isDisabled) {
                                nodes[newNodeInstance.name] = newNodeInstance
                            }
                        }
                    } catch (err) {
                        logger.error(`❌ [server]: Error during initDatabase with file ${file}:`, err)
                    }
                }
            })
        )
        return nodes
    }

    /**
     * Initialize credentials
     */
    private async initializeCredentials() {
        const packagePath = getNodeModulesPackagePath('flowise-components')
        const nodesPath = path.join(packagePath, 'dist', 'credentials')
        const nodeFiles = await this.getFiles(nodesPath)
        return Promise.all(
            nodeFiles.map(async (file) => {
                if (file.endsWith('.credential.js')) {
                    const credentialModule = await require(file)
                    if (credentialModule.credClass) {
                        const newCredInstance = new credentialModule.credClass()
                        newCredInstance.icon = this.credentialIconPath[newCredInstance.name] ?? ''
                        this.componentCredentials[newCredInstance.name] = newCredInstance
                    }
                }
            })
        )
    }

    /**
     * Recursive function to get node files
     * @param {string} dir
     * @returns {string[]}
     */
    private async getFiles(dir: string): Promise<string[]> {
        const dirents = await promises.readdir(dir, { withFileTypes: true })
        const files = await Promise.all(
            dirents.map((dirent: Dirent) => {
                const res = path.resolve(dir, dirent.name)
                return dirent.isDirectory() ? this.getFiles(res) : res
            })
        )
        return Array.prototype.concat(...files)
    }
}
