<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

/** JSON endpoints for the bell. Every query is limited to the logged-in user's own notifications. */
class NotificationController extends Controller
{
    public function index(Request $request)
    {
        // Background polling must not use up a flash message meant for the next page.
        $request->session()->reflash();

        $user = $request->user();

        return response()->json([
            'unread' => $user->unreadNotifications()->count(),
            'items'  => $user->notifications()->limit(20)->get()->map(fn ($n) => [
                'id'         => $n->id,
                'kind'       => $n->data['kind'] ?? null,
                'title'      => $n->data['title'] ?? 'Notification',
                'message'    => $n->data['message'] ?? '',
                'url'        => $n->data['url'] ?? null,
                'read'       => $n->read_at !== null,
                'created_at' => $n->created_at?->toIso8601String(),
            ]),
        ]);
    }

    public function read(Request $request, string $id)
    {
        $request->session()->reflash();
        $request->user()->notifications()->findOrFail($id)->markAsRead();

        return response()->noContent();
    }

    public function readAll(Request $request)
    {
        $request->session()->reflash();
        $request->user()->unreadNotifications()->update(['read_at' => now()]);

        return response()->noContent();
    }
}