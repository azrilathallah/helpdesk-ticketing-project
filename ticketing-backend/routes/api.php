<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\SubmissionController;
use App\Http\Controllers\Api\ApprovalController;
use App\Http\Controllers\Api\ChoiceOptionController;
use App\Http\Controllers\SignatureVerificationController;

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');

// Public routes
Route::post('/login', [AuthController::class, 'login']);
Route::get('/verify-signature/{submission}/{role}', [SignatureVerificationController::class, 'show'])
    ->name('signature.verify');

// Protected routes
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/user',      [AuthController::class, 'user']);

    // Dashboard Stats Routes
    Route::get('/dashboard/stats', [
        SubmissionController::class,
        'dashboardStats'
    ]);

    // Submission Routes
    Route::get('/submissions', [
        SubmissionController::class,
        'index'
    ]);

    Route::post('/submissions', [
        SubmissionController::class,
        'store'
    ]);

    Route::get('/submissions/{submission}', [
        SubmissionController::class,
        'show'
    ]);

    Route::get('/submissions/{submission}/attachments/{index}', [
        SubmissionController::class,
        'attachment'
    ])->whereNumber('index');

    Route::post('/submissions/{submission}', [
        SubmissionController::class,
        'update'
    ]);

    Route::post('/submissions/{submission}/cancel', [
        SubmissionController::class,
        'cancel'
    ]);

    // Approval Routes
    Route::get('/approvals', [
        ApprovalController::class,
        'index'
    ]);

    Route::get('/approvals/{submission}', [
        ApprovalController::class,
        'show'
    ]);

    Route::get('/approvals/{submission}/attachments/{index}', [
        ApprovalController::class,
        'attachment'
    ])->whereNumber('index');

    Route::get('/approvals/{submission}/pdf', [
        ApprovalController::class,
        'pdf'
    ]);

    Route::post('/approvals/{submission}/approve-acc-depthead', [
        ApprovalController::class,
        'approveAccDeptHead'
    ]);

    Route::post('/approvals/{submission}/approve-divhead', [
        ApprovalController::class,
        'approveDivHead'
    ]);

    Route::post('/approvals/{submission}/fill-accounting', [
        ApprovalController::class,
        'fillAccounting'
    ]);

    Route::post('/approvals/{submission}/approve-accountinghead', [
        ApprovalController::class,
        'approveAccountingHead'
    ]);

    Route::post('/approvals/{submission}/fill-tax', [
        ApprovalController::class,
        'fillTax'
    ]);

    Route::post('/approvals/{submission}/approve-taxhead', [
        ApprovalController::class,
        'approveTaxHead'
    ]);

    Route::post('/approvals/{submission}/submit-cr', [
        ApprovalController::class,
        'submitCr'
    ]);

    Route::post('/approvals/{submission}/assign-module', [
        ApprovalController::class,
        'assignModule'
    ]);

    Route::post('/approvals/{submission}/approve-requestor', [
        ApprovalController::class,
        'approveRequestor'
    ]);

    Route::post('/approvals/{submission}/approve-itsaphead', [
        ApprovalController::class,
        'approveITSapHead'
    ]);

    Route::post('/approvals/{submission}/resolve', [
        ApprovalController::class,
        'resolve'
    ]);

    Route::post('/approvals/{submission}/cancel', [
        ApprovalController::class,
        'cancel'
    ]);

    Route::post('/approvals/{submission}/reject', [
        ApprovalController::class,
        'reject'
    ]);

    Route::post('/approvals/{submission}/revise', [
        ApprovalController::class,
        'revise',
    ]);

    // Database-driven options for select/radio/checkbox fields
    Route::get('/choice-options/{key}', [
        ChoiceOptionController::class,
        'index',
    ]);
});
