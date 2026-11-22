<?php

namespace App\Policies;

use App\Models\Project;
use App\Models\User;
use Illuminate\Auth\Access\Response;

class ProjectPolicy
{
    /**
     * Other users' projects answer 404 so their existence isn't revealed.
     */
    public function update(User $user, Project $project): Response
    {
        return $user->id === $project->user_id ? Response::allow() : Response::denyAsNotFound();
    }
}
