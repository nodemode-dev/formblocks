import { buildTrace, type TraceInput } from './bvh';

const scope = self as unknown as { onmessage: ((e: MessageEvent<TraceInput>) => void) | null; postMessage(message: unknown, transfer: Transferable[]): void };

scope.onmessage = (e) => {
  const data = buildTrace(e.data);
  scope.postMessage(data, [data.nodes.buffer, data.tris.buffer]);
};
