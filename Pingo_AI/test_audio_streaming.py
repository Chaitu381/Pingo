"""Offline tests for the changed streaming paths; no Gemini SDK or hardware required."""
import asyncio
import ast
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch, AsyncMock
from audio_runtime import LiveAudio

SOURCE = ast.parse(Path(__file__).with_name('voice_assistant.py').read_text())
LIVE = next(n for n in SOURCE.body if isinstance(n, ast.AsyncFunctionDef) and n.name == 'run_live_session')

def extract(name, namespace):
    node = next(n for n in LIVE.body if isinstance(n, ast.AsyncFunctionDef) and n.name == name)
    exec(compile(ast.Module(body=[node], type_ignores=[]), '<streaming-test>', 'exec'), namespace)
    return namespace[name]

class StreamingTests(unittest.IsolatedAsyncioTestCase):
    async def sender(self, chunks, lock=None):
        queue = asyncio.Queue(16)
        for at, data in chunks:
            queue.put_nowait((at, data))
        sent = []
        metrics = []
        done = asyncio.Event()
        async def send_realtime_input(audio):
            sent.append(audio.data)
            done.set()
        env = dict(asyncio=asyncio, time=time, mic_queue=queue, send_lock=lock or asyncio.Lock(),
                   observe=lambda k,v:metrics.append((k,v)), full_duplex=True,
                   speaking=asyncio.Event(), types=SimpleNamespace(Blob=SimpleNamespace))
        task = asyncio.create_task(extract('send_audio', env)(SimpleNamespace(send_realtime_input=send_realtime_input)))
        try:
            await asyncio.wait_for(done.wait(), 1)
        finally:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        return sent, metrics

    async def test_single_chunk(self):
        sent, _ = await self.sender([(time.monotonic(), b'a'*640)])
        self.assertEqual(sent, [b'a'*640])

    async def test_batch_order(self):
        now = time.monotonic()
        sent, _ = await self.sender([(now,b'a'*640),(now,b'b'*640)])
        self.assertEqual(sent,[b'a'*640+b'b'*640])

    async def test_stale_chunk(self):
        now = time.monotonic()
        sent, metrics = await self.sender([(now-1,b'a'*640),(now,b'b'*640)])
        self.assertEqual(sent,[b'b'*640])
        self.assertIn(('mic_stale',1), metrics)

    async def test_lock_contention_measured(self):
        lock = asyncio.Lock()
        await lock.acquire()
        asyncio.get_running_loop().call_later(.025,lock.release)
        _, metrics = await self.sender([(time.monotonic(),b'a'*640)], lock)
        self.assertGreaterEqual(dict(metrics)['mic_lock_ms'], 10)

    async def test_pcm_alignment(self):
        with self.assertRaisesRegex(RuntimeError,'odd byte'):
            await LiveAudio().write(b'x')

    async def test_cancel_spawn_reaps_process(self):
        proc = object()
        entered = asyncio.Event()
        release = asyncio.Event()
        async def spawn(*a,**kw):
            entered.set()
            await release.wait()
            return proc
        with patch('asyncio.create_subprocess_exec',spawn), patch.object(LiveAudio,'_kill_process',new_callable=AsyncMock) as kill:
            task = asyncio.create_task(LiveAudio._spawn('fake'))
            await entered.wait()
            task.cancel()
            release.set()
            with self.assertRaises(asyncio.CancelledError): await task
            kill.assert_awaited_once_with(proc)

if __name__ == '__main__': unittest.main()
