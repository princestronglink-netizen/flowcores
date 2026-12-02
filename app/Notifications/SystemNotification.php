<?php

namespace App\Notifications;

use Illuminate\Notifications\Notification;

/** One in-app (bell) notification. Add 'mail' to via() later for email. */
class SystemNotification extends Notification
{
    public function __construct(
        private string $kind,     // 'client_po' | 'delivery'
        private string $title,
        private string $message,
        private string $url,
        
    ) {
    }

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toArray(object $notifiable): array
    {
        return [
            'kind'    => $this->kind,
            'title'   => $this->title,
            'message' => $this->message,
            'url'     => $this->url,
        ];
    }
}