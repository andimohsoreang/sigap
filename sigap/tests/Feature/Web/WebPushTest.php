<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\ChatConversation;
use App\Models\PushSubscription;
use App\Models\User;
use App\Modules\ContactCenter\ChatService;
use App\Services\Notifications\InAppDriver;
use App\Services\Notifications\SendWebPush;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Minishlink\WebPush\VAPID;
use Tests\TestCase;

class WebPushTest extends TestCase
{
    use RefreshDatabase;

    private function aktifkan(): void
    {
        $k = VAPID::createVapidKeys();
        config(['services.webpush.public_key' => $k['publicKey'], 'services.webpush.private_key' => $k['privateKey']]);
    }

    private function langganan(): array
    {
        return ['endpoint' => 'https://fcm.googleapis.com/fcm/send/uji-123', 'keys' => ['p256dh' => 'BPubKeyUji', 'auth' => 'authUji'], 'content_encoding' => 'aes128gcm'];
    }

    public function test_officer_registers_and_removes_this_device(): void
    {
        $this->aktifkan();
        $admin = User::factory()->admin(UserRole::SuperAdmin)->create();

        $this->actingAs($admin)->postJson('/admin/push/langganan', $this->langganan())->assertCreated();
        $this->actingAs($admin)->postJson('/admin/push/langganan', $this->langganan())->assertCreated();
        $this->assertSame(1, PushSubscription::query()->where('user_id', $admin->id)->count());

        $this->actingAs($admin)->deleteJson('/admin/push/langganan', ['endpoint' => $this->langganan()['endpoint']])->assertOk();
        $this->assertSame(0, PushSubscription::query()->count());
    }

    public function test_device_moves_to_the_account_that_enabled_it_last(): void
    {
        $this->aktifkan();
        [$a, $b] = User::factory()->admin(UserRole::SuperAdmin)->count(2)->create()->all();

        $this->actingAs($a)->postJson('/admin/push/langganan', $this->langganan())->assertCreated();
        $this->actingAs($b)->postJson('/admin/push/langganan', $this->langganan())->assertCreated();

        $this->assertSame([$b->id], PushSubscription::query()->pluck('user_id')->all());
    }

    public function test_citizens_and_unconfigured_servers_cannot_register(): void
    {
        $warga = User::factory()->create(['role' => UserRole::Warga]);
        $this->actingAs($warga)->postJson('/admin/push/langganan', $this->langganan())->assertForbidden();

        $admin = User::factory()->admin(UserRole::SuperAdmin)->create();
        $this->actingAs($admin)->postJson('/admin/push/langganan', $this->langganan())->assertNotFound();
    }

    public function test_bell_notification_and_citizen_message_are_pushed(): void
    {
        $this->aktifkan();
        Bus::fake([SendWebPush::class]);
        $admin = User::factory()->admin(UserRole::SuperAdmin)->create(['is_serving' => true]);

        app(InAppDriver::class)->send($admin, ['title' => 'Tiket baru', 'body' => 'TKT-1', 'cta_url' => '/admin/tiket/1', 'event' => 'tiket_baru']);
        Bus::assertDispatched(SendWebPush::class, fn (SendWebPush $j) => $j->userIds === [$admin->id] && $j->pesan['url'] === '/admin/tiket/1');

        $conversation = ChatConversation::query()->create(['guest_token' => str_repeat('a', 40), 'guest_name' => 'Warga Uji', 'subject' => 'Live Chat', 'assigned_to' => $admin->id, 'mode' => 'staff']);
        app(ChatService::class)->send($conversation, 'Halo petugas', 'guest');
        Bus::assertDispatched(SendWebPush::class, fn (SendWebPush $j) => $j->pesan['judul'] === 'Pesan baru dari warga' && $j->userIds === [$admin->id]);
    }
}
