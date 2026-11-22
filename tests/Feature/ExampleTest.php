<?php

use App\Models\User;

test('guests see the landing page and are sent to login for the drive', function () {
    $this->get(route('home'))->assertOk()->assertInertia(fn ($page) => $page->component('welcome')->where('canRegister', true));
    $this->get('/drive')->assertRedirect('/login');
    $this->get('/login')->assertOk();
});

test('the first account can register, later ones cannot when registration is closed', function () {
    config(['drive.allow_registration' => false]);

    $this->get('/register')->assertOk();

    $this->post('/register', [
        'name' => 'Owner',
        'email' => 'owner@example.com',
        'password' => 'password123',
        'password_confirmation' => 'password123',
    ])->assertRedirect('/drive');

    $this->post('/logout');

    $this->get('/register')->assertNotFound();
    $this->post('/register', [
        'name' => 'Intruder',
        'email' => 'intruder@example.com',
        'password' => 'password123',
        'password_confirmation' => 'password123',
    ])->assertForbidden();

    expect(User::count())->toBe(1);
});

test('users can sign in and see their drive', function () {
    $user = User::factory()->create();

    $this->post('/login', ['email' => $user->email, 'password' => 'password'])->assertRedirect('/drive');

    $this->get('/drive')->assertOk()->assertInertia(fn ($page) => $page->component('drive/index')->where('view', 'folder'));
});

test('anyone can register when registration is open', function () {
    config(['drive.allow_registration' => true]);
    User::factory()->create();

    $this->get('/login')->assertInertia(fn ($page) => $page->where('canRegister', true));
    $this->post('/register', [
        'name' => 'Friend',
        'email' => 'friend@example.com',
        'password' => 'password123',
        'password_confirmation' => 'password123',
    ])->assertRedirect('/drive');

    expect(User::count())->toBe(2);
});

test('signed-in users skip the landing page', function () {
    $this->actingAs(User::factory()->create())->get('/')->assertRedirect('/drive');
});
