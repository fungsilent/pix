import { appApi } from '@pix/shared'

import { isWebSocketOriginAllowed } from '#/lib/http-origin'

import type { EventServer, EventSocket } from '@pix/event/server'
import type { Event } from '@pix/shared'
import type { Elysia } from 'elysia'

type EventWebSocketOptions = {
    eventServer: EventServer<string, Event.ServerEvent>
    onConnected: (socket: EventSocket) => void | Promise<void>
    onDisconnected: () => void
}

export function createEventRoutes(options: EventWebSocketOptions) {
    const { eventServer, onConnected, onDisconnected } = options

    return (app: Elysia) => app
        .ws('/event', {
            beforeHandle: ({ request, status }) => {
                const origin = request.headers.get('origin')
                const host = request.headers.get('host')

                if (!isWebSocketOriginAllowed(origin, host)) {
                    return status(403, {
                        error: {
                            code: 'ORIGIN_NOT_ALLOWED',
                            message: 'WebSocket origin is not allowed.',
                        },
                    })
                }
            },
            query: appApi.eventQuery,
            open: async ws => {
                eventServer.connect({
                    key: ws.raw,
                    clientId: ws.data.query.clientId,
                    socket: ws,
                })
                await onConnected(ws)
            },
            close: ws => {
                eventServer.disconnect(ws.raw)
                onDisconnected()
            },
        })
}
