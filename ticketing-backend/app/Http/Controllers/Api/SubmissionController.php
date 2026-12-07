<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Submission;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use App\Models\SubmissionApproval;
use App\Services\Approval\ApprovalWorkflowService;
use App\Services\SubmissionAttachmentService;
use App\Services\Email\TicketEmailNotificationService;

class SubmissionController extends Controller
{
    private const MAX_ATTACHMENTS = 1;

    public function __construct(
        private TicketEmailNotificationService $emailNotifier,
        private ApprovalWorkflowService $workflow
    ) {}

    /**
     * GET /submissions
     */
    public function index(Request $request)
    {
        $submissions = Submission::query()
            ->where('requestor_id', $request->user()->id)
            ->latest()
            ->get()
            ->map(fn(Submission $submission) => $this->transform($submission));

        return response()->json([
            'data' => $submissions,
        ]);
    }

    /**
     * GET /dashboard/stats
     */
    public function dashboardStats(Request $request)
    {
        $requestorId = $request->user()->id;

        $baseQuery = Submission::query()
            ->where('requestor_id', $requestorId);

        $total = (clone $baseQuery)
            ->where('status', '!=', Submission::STATUS_DRAFT)
            ->count();

        $open = (clone $baseQuery)
            ->whereIn('status', [
                Submission::STATUS_REVIEW_ACC_DEPT_HEAD,
                Submission::STATUS_REVIEW_DIV_HEAD,
                Submission::STATUS_WAITING_PIC,
            ])
            ->count();

        $inProgress = (clone $baseQuery)
            ->whereIn('status', [
                Submission::STATUS_REVIEW_REQUESTOR,
                Submission::STATUS_APPROVED_REQUESTOR,
                Submission::STATUS_APPROVED_ACC_DEPT_HEAD,
                Submission::STATUS_APPROVED_DIV_HEAD,
                Submission::STATUS_REVIEW_ACCOUNTING_HEAD,
                Submission::STATUS_APPROVED_ACCOUNTING_HEAD,
                Submission::STATUS_REVIEW_TAX_HEAD,
                Submission::STATUS_APPROVED_TAX_HEAD,
                Submission::STATUS_REVIEW_IT_SAP_HEAD,
                Submission::STATUS_APPROVED_IT_SAP_HEAD,
                Submission::STATUS_REVISION_REQUESTOR,
                Submission::STATUS_REVISION_ACCOUNTING,
                Submission::STATUS_REVISION_TAX,
                Submission::STATUS_REVISION_PIC,
            ])
            ->count();

        $closed = (clone $baseQuery)
            ->where(
                'status',
                Submission::STATUS_TICKET_SOLVED
            )
            ->count();

        $rejected = (clone $baseQuery)
            ->whereIn(
                'status',
                [Submission::STATUS_TICKET_REJECTED, Submission::STATUS_TICKET_CANCELLED]
            )
            ->count();

        return response()->json([
            'data' => [
                'total' => $total,
                'open' => $open,
                'in_progress' => $inProgress,
                'closed' => $closed,
                'rejected' => $rejected,
            ],
        ]);
    }

    /**
     * GET /submissions/{submission}
     */
    public function show(
        Request $request,
        Submission $submission
    ) {
        $this->ensureOwner($request, $submission);

        $submission->load([
            'requestor',
            'approvals.actor',
        ]);

        return response()->json([
            'data' => $this->transform(
                $submission,
                true
            ),
        ]);
    }

    /**
     * GET /submissions/{submission}/attachments/{index}
     */
    public function attachment(
        Request $request,
        Submission $submission,
        int $index
    ) {
        $this->ensureOwner($request, $submission);

        return SubmissionAttachmentService::response(
            $submission,
            $index
        );
    }

    /**
     * POST /submissions
     */
    public function store(Request $request)
    {
        $data = $this->validatePayload($request);

        $submission = DB::transaction(function () use (
            $request,
            $data
        ) {
            $type = $data['type'];

            $prefix = $type === 'SAP'
                ? 'HD_SAP'
                : 'HD_IT';

            $year = (int) now()->format('Y');

            $sequence = DB::table('form_sequences')
                ->where('prefix', $prefix)
                ->where('year', $year)
                ->lockForUpdate()
                ->first();

            /*
             * Jika belum ada sequence untuk tahun ini.
             */
            if (!$sequence) {
                DB::table('form_sequences')->insert([
                    'prefix' => $prefix,
                    'year' => $year,
                    'last_number' => 0,
                ]);

                $sequence = DB::table('form_sequences')
                    ->where('prefix', $prefix)
                    ->where('year', $year)
                    ->lockForUpdate()
                    ->first();
            }

            $nextNumber = ((int) $sequence->last_number) + 1;

            DB::table('form_sequences')
                ->where('id', $sequence->id)
                ->update([
                    'last_number' => $nextNumber,
                ]);

            $number =
                $prefix .
                $year .
                str_pad(
                    (string) $nextNumber,
                    5,
                    '0',
                    STR_PAD_LEFT
                );

            $isSubmitted = $data['status'] === 'SUBMITTED';

            $submission = Submission::create([
                'requestor_id' => $request->user()->id,
                'number' => $number,
                'type' => $type,
                'category' => $data['category'] ?? null,
                'sub_category' => $data['sub_category'] ?? null,
                'form_type' => $data['form_type'],

                'status' => $isSubmitted
                    ? Submission::initialStatusFor($data['sub_category'] ?? null, $data['category'] ?? null)
                    : Submission::STATUS_DRAFT,

                'form_data' => $data['form_data'],

                'attachments' => null,
            ]);

            /*
             * Simpan attachment jika ada.
             */
            $submission->attachments =
                $this->storeFiles(
                    $request,
                    $submission
                );

            $submission->save();

            if ($isSubmitted) {
                SubmissionApproval::create([
                    'submission_id' => $submission->id,
                    'step' => 'REQUESTOR_SUBMIT',
                    'action' => 'SUBMITTED',
                    'acted_by' => $request->user()->id,
                    'notes' => null,
                    'created_at' => now(),
                ]);
            }

            return $submission;
        }, 5);

        if ($submission->status !== Submission::STATUS_DRAFT) {
            $this->emailNotifier->notify($submission, 'submitted', $request->user());
        }

        return response()->json([
            'message' =>
            $submission->status === 'DRAFT'
                ? 'The request was successfully saved as a draft.'
                : 'The request was successfully submitted.',

            'data' => $this->transform(
                $submission,
                true
            ),
        ], 201);
    }

    /**
     * POST /submissions/{submission}
     */
    public function update(
        Request $request,
        Submission $submission
    ) {
        $this->ensureOwner(
            $request,
            $submission
        );

        $canEdit = in_array($submission->status, [
            Submission::STATUS_DRAFT,
            Submission::STATUS_REVISION_REQUESTOR,
        ], true);

        if (!$canEdit) {
            return response()->json([
                'message' => 'This request cannot be edited.',
            ], 422);
        }

        $data = $this->validatePayload($request);

        $existingAttachments = array_values($submission->attachments ?? []);
        $keepIndexes = $this->keepAttachmentIndexes($request, count($existingAttachments));

        $keptAttachments = [];
        $removedAttachments = [];

        foreach ($existingAttachments as $index => $file) {
            if (in_array($index, $keepIndexes, true)) {
                $keptAttachments[] = $file;
            } else {
                $removedAttachments[] = $file;
            }
        }

        $newFileCount = count($request->file('attachments', []));

        if (count($keptAttachments) + $newFileCount > self::MAX_ATTACHMENTS) {
            throw ValidationException::withMessages([
                'attachments' => 'Only one file is allowed. Please remove the current file before uploading a new one.',
            ]);
        }

        $wasRevision = $submission->status === Submission::STATUS_REVISION_REQUESTOR;

        $submission->update([
            'type' => $data['type'],

            'category' =>
            $data['category'] ?? null,

            'sub_category' =>
            $data['sub_category'] ?? null,

            'form_type' =>
            $data['form_type'],

            'form_data' =>
            $data['form_data'],
        ]);

        if ($removedAttachments || $newFileCount > 0) {
            $submission->attachments = array_merge(
                $keptAttachments,
                $this->storeFiles($request, $submission)
            );

            $submission->save();

            $this->deleteStoredFiles($removedAttachments);
        }

        /*
         * Draft / Revision -> Submit.
         */
        if ($data['status'] === 'SUBMITTED') {
            $submission->status = Submission::initialStatusFor(
                $submission->sub_category,
                $submission->category
            );

            $submission->updated_at = now();
            $submission->save();

            SubmissionApproval::create([
                'submission_id' => $submission->id,
                'step' => $wasRevision
                    ? 'REQUESTOR_RESUBMIT'
                    : 'REQUESTOR_SUBMIT',
                'action' => $wasRevision
                    ? 'RESUBMITTED'
                    : 'SUBMITTED',
                'acted_by' => $request->user()->id,
                'notes' => null,
                'created_at' => now(),
            ]);

            $this->emailNotifier->notify(
                $submission,
                $wasRevision ? 'resubmitted' : 'submitted',
                $request->user()
            );
        }

        $firstApprover = match ($submission->status) {
            Submission::STATUS_WAITING_PIC => strtolower(trim((string) $submission->category)) === 'support'
                ? 'SAP Support PIC'
                : 'SAP PIC',
            Submission::STATUS_REVIEW_ACC_DEPT_HEAD => 'Accounting Department Head',
            Submission::STATUS_REVIEW_ACCOUNTING_HEAD => 'Accounting Head',
            default => 'Division Head',
        };

        return response()->json([
            'message' => $data['status'] === 'SUBMITTED'
                ? (
                    $wasRevision
                    ? "The revision has been successfully resubmitted and is awaiting approval from {$firstApprover}."
                    : "The request was successfully submitted and is awaiting review by {$firstApprover}."
                )
                : 'Draft was successfully updated.',

            'data' => $this->transform(
                $submission->fresh([
                    'requestor',
                    'approvals.actor',
                ]),
                true
            ),
        ]);
    }

    /**
     * Validation dasar payload.
     */
    private function validatePayload(
        Request $request
    ): array {
        $request->validate([
            'data' => [
                'required',
                'json',
            ],

            'attachments' => [
                'sometimes',
                'array',
                'max:' . self::MAX_ATTACHMENTS,
            ],

            'attachments.*' => [
                'file',
                'max:10240',
            ],

            'keep_attachments' => [
                'sometimes',
                'nullable',
                'json',
            ],
        ]);

        $payload =
            json_decode(
                $request->input('data'),
                true
            );

        if (!is_array($payload)) {
            throw ValidationException::withMessages([
                'data' =>
                'Invalid form data.',
            ]);
        }

        $status =
            strtoupper(
                $payload['status'] ?? 'DRAFT'
            );

        if (
            !in_array(
                $status,
                [
                    'DRAFT',
                    'SUBMITTED',
                ],
                true
            )
        ) {
            throw ValidationException::withMessages([
                'status' =>
                'Status must be DRAFT or SUBMITTED.',
            ]);
        }

        if (
            empty($payload['type']) ||
            !in_array(
                $payload['type'],
                [
                    'SAP',
                    'IT',
                ],
                true
            )
        ) {
            throw ValidationException::withMessages([
                'type' =>
                'Type must be SAP or IT.',
            ]);
        }

        if (
            empty($payload['form_type'])
        ) {
            throw ValidationException::withMessages([
                'form_type' =>
                'Form type is required.',
            ]);
        }

        return [
            'type' =>
            $payload['type'],

            'category' =>
            $payload['category'] ?? null,

            'sub_category' =>
            $payload['sub_category'] ?? null,

            'form_type' =>
            $payload['form_type'],

            'status' =>
            $status,

            'form_data' =>
            $payload['form_data'] ?? [],
        ];
    }

    /**
     *  Attachment.
     */
    private function storeFiles(
        Request $request,
        Submission $submission
    ): array {
        $files =
            $request->file(
                'attachments',
                []
            );

        if (!$files) {
            return [];
        }

        return collect($files)
            ->map(
                function ($file) use (
                    $submission
                ) {
                    $path =
                        $file->store(
                            'submissions/' .
                                $submission->id,
                            'local'
                        );

                    return [
                        'name' =>
                        $file->getClientOriginalName(),

                        'size' =>
                        $file->getSize(),

                        'type' =>
                        $file->getClientMimeType(),

                        'path' =>
                        $path,
                    ];
                }
            )
            ->values()
            ->all();
    }

    private function keepAttachmentIndexes(
        Request $request,
        int $existingCount
    ): array {
        if (!$request->has('keep_attachments')) {
            return range(0, max($existingCount - 1, -1));
        }

        $indexes = json_decode(
            (string) $request->input('keep_attachments'),
            true
        );

        return collect(is_array($indexes) ? $indexes : [])
            ->filter(fn($index) => is_int($index) && $index >= 0 && $index < $existingCount)
            ->unique()
            ->values()
            ->all();
    }

    private function deleteStoredFiles(array $files): void
    {
        $paths = collect($files)
            ->pluck('path')
            ->filter()
            ->all();

        if ($paths) {
            Storage::disk('local')->delete($paths);
        }
    }

    /**
     * POST /submissions/{submission}/cancel
     */
    public function cancel(Request $request, Submission $submission)
    {
        $this->ensureOwner($request, $submission);

        $terminalStatuses = [
            Submission::STATUS_TICKET_SOLVED,
            Submission::STATUS_TICKET_CANCELLED,
            Submission::STATUS_TICKET_REJECTED,
        ];

        if (in_array($submission->status, $terminalStatuses, true)) {
            return response()->json([
                'message' => 'The request cannot be cancelled.',
            ], 422);
        }

        $request->validate([
            'notes' => 'nullable|string|max:1000',
        ]);

        DB::transaction(function () use ($request, $submission) {
            SubmissionApproval::create([
                'submission_id' => $submission->id,
                'step' => 'REQUESTOR_CANCEL',
                'action' => 'CANCELLED',
                'acted_by' => $request->user()->id,
                'notes' => $request->input('notes') ?: 'The request was canceled by the requester.',
                'created_at' => now(),
            ]);

            $submission->status = Submission::STATUS_TICKET_CANCELLED;
            $submission->save();
        });

        return response()->json([
            'message' => 'The request was successfully canceled.',
            'data' => $this->transform($submission->fresh(['requestor']), true),
        ]);
    }

    private function ensureOwner(
        Request $request,
        Submission $submission
    ): void {
        abort_unless(
            (int) $submission->requestor_id ===
                (int) $request->user()->id,

            403,

            'You do not have access to this request.'
        );
    }

    /**
     * Format response.
     */
    private function transform(
        Submission $submission,
        bool $detail = false
    ): array {
        $data = [
            'id' =>
            $submission->id,

            'number' =>
            $submission->number,

            'type' =>
            $submission->type,

            'category' =>
            $submission->category,

            'sub_category' =>
            $submission->sub_category,

            'form_type' =>
            $submission->form_type,

            'status' =>
            $submission->status,

            'created_at' =>
            $submission->created_at,

            'updated_at' =>
            $submission->updated_at,

            'requestor' => [
                'id' =>
                $submission->requestor_id,

                'name' =>
                $submission->requestor?->name,

                'nik' =>
                $submission->requestor?->nik,

                'email' =>
                $submission->requestor?->email,

                'position' =>
                $submission->requestor?->position,

                'division' =>
                $submission->requestor?->division,

                'department' =>
                $submission->requestor?->department,

                'telephone' =>
                $submission->requestor?->telephone,
            ],
        ];

        if ($detail) {
            $data['form_data'] =
                $submission->form_data;

            $data['attachments'] =
                SubmissionAttachmentService::present(
                    $submission,
                    'submissions'
                );

            $data['approval_steps'] =
                $this->workflow->stepsFor($submission);

            $data['approval_history'] =
                $submission->approvals
                ->map(
                    fn(
                        SubmissionApproval $approval
                    ) => [
                        'id' =>
                        $approval->id,

                        'step' =>
                        $approval->step,

                        'action' =>
                        $approval->action,

                        'notes' =>
                        $approval->notes,

                        'step_data' =>
                        $approval->step_data,

                        'actor' => [
                            'id' =>
                            $approval->acted_by,

                            'name' =>
                            $approval->actor?->name,

                            'email' =>
                            $approval->actor?->email,
                        ],

                        'created_at' =>
                        $approval->created_at,
                    ]
                )
                ->values()
                ->all();
        }

        return $data;
    }
}
