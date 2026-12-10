<?php

namespace App\Http\Controllers;

use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Modules\Access\Level;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;

abstract class Controller
{
    use AuthorizesRequests;

    /** 403 bila admin yang masuk tidak punya fitur ini pada tingkat ini ({@see FeatureAccess}). */
    protected function requireFeature(Feature $feature, Level $level = Level::Lihat): void
    {
        abort_unless(FeatureAccess::allows(request()->user(), $feature, $level), 403, 'Anda belum diberi akses ke fitur '.$feature->label().'.');
    }
}
