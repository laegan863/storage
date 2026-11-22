<?php

namespace App\Policies;

use App\Models\Node;
use App\Models\User;
use Illuminate\Auth\Access\Response;

class NodePolicy
{
    /**
     * Other users' files answer 404 rather than 403 so their existence
     * isn't revealed.
     */
    public function view(User $user, Node $node): Response
    {
        return $user->id === $node->user_id ? Response::allow() : Response::denyAsNotFound();
    }

    public function update(User $user, Node $node): Response
    {
        return $this->view($user, $node);
    }
}
