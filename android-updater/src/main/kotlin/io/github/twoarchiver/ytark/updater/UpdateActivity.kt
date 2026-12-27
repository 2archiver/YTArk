package io.github.twoarchiver.ytark.updater

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.widget.*
import java.text.DateFormat
import java.util.Date

/** Stable view tree: progress changes text only, never destroys D-pad focus. */
class UpdateActivity : Activity() {
    private lateinit var updates: UpdateCoordinator
    private lateinit var installer: InstallCoordinator
    private lateinit var status: TextView
    private lateinit var summary: TextView
    private lateinit var installPermissionInfo: TextView
    private lateinit var notes: TextView
    private lateinit var candidateNotes: TextView
    private lateinit var progress: ProgressBar
    private lateinit var checkButton: Button
    private lateinit var allowInstallsButton: Button
    private lateinit var intervalButton: Button
    private lateinit var primaryButton: Button
    private lateinit var cancelButton: Button
    private lateinit var currentNotesButton: Button
    private lateinit var candidateNotesButton: Button
    private lateinit var detailsButton: Button
    private lateinit var nativeDiagnosticsToggleButton: Button
    private lateinit var nativeDiagnosticsReportButton: Button
    private lateinit var nativeDiagnosticsClearButton: Button
    private lateinit var installed: String
    var visible=false; private set
    private var focusId=101
    private var freshEntryPending=false
    private var permissionEntryAttempted=false
    private var recoverMissingPermissionRoute=true
    private var textDialog: AlertDialog?=null
    private var nativeDiagnosticsWritePending=false
    private var permissionRouteStorageReady=false
    private var permissionRouteStorageUnavailable=false
    private var pendingPermissionActivityResult: Int?=null
    private var initialPermissionDetourSnapshot: PermissionDetourSnapshot?=null
    private lateinit var permissionDetours: PermissionDetourCoordinator
    private val permissionRouteInFlight: Boolean
        get() = permissionDetours.current?.let { it.launched && !it.returned } == true
    private val observer: (UpdateState)->Unit = { s ->
        render(s)
        renderNativeDiagnosticsControls()
        if(permissionRouteStorageReady) {
            installer.stateChanged(s)
            reconcileMissingPermissionRoute(s)
        }
    }
    override fun onCreate(saved: Bundle?) {
        setTheme(android.R.style.Theme_Material_NoActionBar)
        super.onCreate(saved)
        updates=UpdateCoordinator.get(this)
        initialPermissionDetourSnapshot=readPermissionDetourSnapshot(saved)
        permissionDetours=PermissionDetourCoordinator(initialPermissionDetourSnapshot ?: PermissionDetourSnapshot())
        recoverMissingPermissionRoute=permissionDetours.current==null
        installer=InstallCoordinator(this,updates)
        installed=try { packageManager.getPackageInfo(packageName,0).versionName ?: "Unknown" } catch (_: Exception) { "Unknown" }
        focusId=saved?.getInt("focus",101) ?: 101
        permissionEntryAttempted=saved?.getBoolean("permission_entry_attempted",false)
            ?: (permissionDetours.current?.owner == PermissionDetourOwner.ENTRY)
        freshEntryPending=saved?.getBoolean("fresh_entry_pending",saved==null) ?: (saved==null)
        val scroll=ScrollView(this).apply { isFillViewport=true; setBackgroundColor(NativeThemePolicy.background()) }
        val body=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL; setPadding(dp(32),dp(24),dp(32),dp(24)) }
        fun text(size: Float, secondary: Boolean=false): TextView = TextView(this).apply {
            textSize=size; setTextColor(if(secondary) NativeThemePolicy.secondaryText() else NativeThemePolicy.primaryText())
            setPadding(0,dp(6),0,dp(6)); body.addView(this)
        }
        text(28f).text="YTArk Updates"
        summary=text(16f,true); status=text(18f)
        status.accessibilityLiveRegion=View.ACCESSIBILITY_LIVE_REGION_POLITE
        installPermissionInfo=text(14f,true)
        installPermissionInfo.accessibilityLiveRegion=View.ACCESSIBILITY_LIVE_REGION_POLITE
        fun button(id: Int,label: String,action: ()->Unit) = Button(this).apply {
            this.id=id; text=label; textSize=18f; isAllCaps=false; isFocusable=true
            gravity=Gravity.CENTER_VERTICAL or Gravity.START
            minHeight=dp(48); minimumHeight=dp(48); setPadding(dp(20),dp(10),dp(20),dp(10))
            styleButton(this)
            setOnClickListener { action() }
            setOnFocusChangeListener { _,focused -> if(focused) focusId=id }
            // Content-sized rather than screen-wide, with room for long accessibility text.
            body.addView(this,LinearLayout.LayoutParams(-2,-2).apply { bottomMargin=dp(8) })
        }
        allowInstallsButton=button(108,"Allow installs") { allowInstallAuthorization() }
        checkButton=button(101,"Check for updates") { updates.check() }
        intervalButton=button(102,"Automatically check: Every 1 hour") {
            val choices=arrayOf("Every 1 hour","Every 3 hours","Never")
            val hours=intArrayOf(1,3,0)
            val dialog=AlertDialog.Builder(this,android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Automatically check")
                .setSingleChoiceItems(choices,hours.indexOf(updates.state.hours)) { dialog,index ->
                    updates.setHours(hours[index]); dialog.dismiss()
                }.setNegativeButton("Back",null).create()
            dialog.setOnDismissListener { intervalButton.requestFocus() }
            dialog.show()
            styleButton(dialog.getButton(AlertDialog.BUTTON_NEGATIVE))
        }
        primaryButton=button(103,"Download & install") { if(updates.state.verifiedPath!=null) installer.install() else updates.download() }
        progress=ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal).apply {
            max=1000; progressTintList=ColorStateList.valueOf(NativeThemePolicy.primaryText())
            indeterminateTintList=ColorStateList.valueOf(NativeThemePolicy.primaryText())
            body.addView(this,LinearLayout.LayoutParams(-1,dp(4)))
        }
        cancelButton=button(104,"Cancel download") { updates.cancel() }
        text(14f,true).text="Android may defer automatic checks. Downloads never open the installer in the background."
        text(21f).text="What's new"
        notes=text(16f)
        notes.text="Installed $installed\n${ReleaseHighlights.summary(installed)}"
        currentNotesButton=button(105,"What changed · installed version") {
            showNotes("YTArk $installed",ReleaseHighlights.details(installed) ?: ReleaseHighlights.FALLBACK,currentNotesButton)
        }
        currentNotesButton.isEnabled=ReleaseHighlights.details(installed)!=null
        candidateNotes=text(16f)
        candidateNotesButton=button(106,"What changed · available update") {
            updates.state.candidate?.let { c ->
                showNotes("YTArk ${c.version}",ReleaseHighlights.details(c.version) ?: UpdatePresentation.releaseChanges(c.notes).let { (summary,changes) -> changes.joinToString("\n").ifBlank { summary } },candidateNotesButton)
            }
        }
        detailsButton=button(107,"Technical details") {
            val body=UpdatePresentation.technical(updates.state)
            if(body.isNotBlank()) showNotes("Technical details",body,detailsButton)
        }
        detailsButton.visibility=View.GONE
        text(14f,true).text="Android updater diagnostics are separate from browser diagnostics. Native collection defaults off, stays on this device, and can be viewed or cleared here. No installer, download or permission decision is automated by reports."
        nativeDiagnosticsToggleButton=button(109,"Enable Android updater diagnostics") {
            val next=!AndroidDiagnostics.enabled()
            nativeDiagnosticsWritePending=true
            renderNativeDiagnosticsControls()
            AndroidDiagnostics.setEnabledAsync(next) { persisted -> runOnUiThread {
                nativeDiagnosticsWritePending=false
                if(isFinishing || isDestroyed) return@runOnUiThread
                renderNativeDiagnosticsControls()
                val message=when {
                    persisted && next -> "Native updater events start now. Startup milestones are not reconstructed; relaunch with diagnostics on to capture them."
                    persisted -> "Native diagnostics stopped. Saved reports remain until cleared."
                    !next -> "Native diagnostics stopped immediately, but the off choice could not be saved and may not survive an app restart."
                    else -> "Native diagnostics could not be started or saved; collection remains off. Check local storage and retry."
                }
                Toast.makeText(this,message,Toast.LENGTH_LONG).show()
            } }
        }
        nativeDiagnosticsReportButton=button(110,"View Android updater diagnostics") { showNativeDiagnosticsReport() }
        nativeDiagnosticsClearButton=button(111,"Clear Android updater diagnostics") { confirmClearNativeDiagnostics() }
        val width=minOf(resources.displayMetrics.widthPixels,dp(760))
        scroll.addView(body,FrameLayout.LayoutParams(width,-2,Gravity.CENTER_HORIZONTAL)); setContentView(scroll)
        renderNativeDiagnosticsControls()
        AndroidDiagnostics.initialize(applicationContext) {
            runOnUiThread {
                if(!isFinishing && !isDestroyed) renderNativeDiagnosticsControls()
            }
        }
        renderInstallPermissionState()
        loadPermissionDetourState()
    }
    /** State drawables apply immediately, including disabled-before-first-focus and touch press. */
    private fun styleButton(button: Button) {
        val disabled=intArrayOf(-android.R.attr.state_enabled)
        val focused=intArrayOf(android.R.attr.state_focused)
        val pressed=intArrayOf(android.R.attr.state_pressed)
        val normal=intArrayOf()
        fun shape(color: Int,stroke: Int)=GradientDrawable().apply {
            setColor(color); cornerRadius=dp(24).toFloat(); setStroke(dp(2),stroke)
        }
        button.backgroundTintList=null
        button.stateListAnimator=null
        button.background=StateListDrawable().apply {
            addState(disabled,shape(NativeThemePolicy.disabledSurface(),NativeThemePolicy.divider()))
            addState(focused,shape(NativeThemePolicy.focus(),NativeThemePolicy.focus()))
            addState(pressed,shape(NativeThemePolicy.focus(),NativeThemePolicy.focus()))
            addState(normal,shape(NativeThemePolicy.card(),NativeThemePolicy.card()))
        }
        button.setTextColor(ColorStateList(arrayOf(disabled,focused,pressed,normal),intArrayOf(
            NativeThemePolicy.disabledText(),NativeThemePolicy.onFocus(),NativeThemePolicy.onFocus(),NativeThemePolicy.primaryText())))
    }
    private fun showNotes(title: String,body: String,source: Button) {
        if (textDialog?.isShowing == true) return
        val contentText=TextView(this).apply {
            text=body.take(4000)
            textSize=16f
            setLineSpacing(dp(6).toFloat(),1f)
            setTextColor(NativeThemePolicy.primaryText())
            setPadding(dp(20),dp(14),dp(20),dp(14))
            gravity=Gravity.TOP or Gravity.START
            isFocusable=false
        }
        val content=ScrollView(this).apply {
            isFillViewport=false
            isFocusable=true
            isFocusableInTouchMode=true
            addView(contentText,FrameLayout.LayoutParams(-1,-2))
        }
        val dialog=AlertDialog.Builder(this,android.R.style.Theme_Material_Dialog_Alert)
            .setTitle(title).setView(content).setPositiveButton("Back",null).create()
        textDialog=dialog
        var backButton: Button?=null
        content.setOnKeyListener { _, keyCode, event ->
            if (event.action!=android.view.KeyEvent.ACTION_DOWN) return@setOnKeyListener false
            when (keyCode) {
                android.view.KeyEvent.KEYCODE_DPAD_DOWN -> {
                    if (content.canScrollVertically(1)) content.smoothScrollBy(0,dp(64)) else backButton?.requestFocus()
                    true
                }
                android.view.KeyEvent.KEYCODE_DPAD_UP -> {
                    if (content.canScrollVertically(-1)) content.smoothScrollBy(0,-dp(64)) else backButton?.requestFocus()
                    true
                }
                android.view.KeyEvent.KEYCODE_DPAD_CENTER,
                android.view.KeyEvent.KEYCODE_ENTER,
                android.view.KeyEvent.KEYCODE_NUMPAD_ENTER -> {
                    backButton?.performClick()
                    true
                }
                else -> false
            }
        }
        dialog.setOnDismissListener {
            if (textDialog===dialog) textDialog=null
            if (!isFinishing && !isDestroyed) window?.decorView?.post {
                if (source.isEnabled && source.visibility==View.VISIBLE) source.requestFocus()
                else requestFallbackFocus()
            }
        }
        dialog.show()
        val width=minOf(resources.displayMetrics.widthPixels-dp(48),dp(720)).coerceAtLeast(dp(240))
        val height=(resources.displayMetrics.heightPixels-dp(96)).coerceAtLeast(dp(240))
        dialog.window?.setLayout(width,height)
        backButton=dialog.getButton(AlertDialog.BUTTON_POSITIVE)
        styleButton(backButton!!)
        content.requestFocus()
    }
    private fun renderNativeDiagnosticsControls() {
        val enabled=AndroidDiagnostics.enabled()
        nativeDiagnosticsToggleButton.text=if(enabled) "Disable Android updater diagnostics" else "Enable Android updater diagnostics"
        nativeDiagnosticsToggleButton.contentDescription=if(enabled) "Stop native updater diagnostics collection" else "Start opt-in native updater diagnostics collection"
        nativeDiagnosticsToggleButton.isEnabled=!nativeDiagnosticsWritePending
        nativeDiagnosticsReportButton.isEnabled=!nativeDiagnosticsWritePending
        nativeDiagnosticsClearButton.isEnabled=!nativeDiagnosticsWritePending
    }

    private fun showNativeDiagnosticsReport() {
        if(textDialog?.isShowing==true) return
        val body=TextView(this).apply {
            text=AndroidDiagnostics.report().take(NativeDiagnosticsPolicy.MAX_REPORT_CHARS)
            textSize=14f
            setTextColor(NativeThemePolicy.primaryText())
            setPadding(dp(20),dp(12),dp(20),dp(12))
            gravity=Gravity.TOP or Gravity.START
            isFocusable=false
        }
        val content=ScrollView(this).apply {
            isFillViewport=false
            isFocusable=true
            isFocusableInTouchMode=true
            isVerticalScrollBarEnabled=true
            addView(body,FrameLayout.LayoutParams(-1,-2))
        }
        val dialog=AlertDialog.Builder(this,android.R.style.Theme_Material_Dialog_Alert)
            .setTitle("Android updater diagnostics")
            .setView(content)
            .setPositiveButton("Back",null)
            .create()
        textDialog=dialog
        var backButton: Button?=null
        content.setOnKeyListener { _, keyCode, event ->
            if(event.action!=android.view.KeyEvent.ACTION_DOWN) return@setOnKeyListener false
            when(keyCode) {
                android.view.KeyEvent.KEYCODE_DPAD_DOWN -> {
                    if(content.canScrollVertically(1)) content.smoothScrollBy(0,dp(64)) else backButton?.requestFocus()
                    true
                }
                android.view.KeyEvent.KEYCODE_DPAD_UP -> {
                    if(content.canScrollVertically(-1)) content.smoothScrollBy(0,-dp(64)) else backButton?.requestFocus()
                    true
                }
                android.view.KeyEvent.KEYCODE_DPAD_CENTER,
                android.view.KeyEvent.KEYCODE_ENTER,
                android.view.KeyEvent.KEYCODE_NUMPAD_ENTER -> {
                    backButton?.performClick()
                    true
                }
                else -> false
            }
        }
        dialog.setOnDismissListener {
            if(textDialog===dialog) textDialog=null
            if(!isFinishing && !isDestroyed) window?.decorView?.post {
                if(nativeDiagnosticsReportButton.isEnabled && nativeDiagnosticsReportButton.visibility==View.VISIBLE)
                    nativeDiagnosticsReportButton.requestFocus()
                else requestFallbackFocus()
            }
        }
        dialog.show()
        val width=minOf(resources.displayMetrics.widthPixels-dp(48),dp(720)).coerceAtLeast(dp(240))
        val height=(resources.displayMetrics.heightPixels-dp(96)).coerceAtLeast(dp(240))
        dialog.window?.setLayout(width,height)
        backButton=dialog.getButton(AlertDialog.BUTTON_POSITIVE)
        styleButton(backButton!!)
        content.requestFocus()
    }

    private fun confirmClearNativeDiagnostics() {
        val dialog=AlertDialog.Builder(this,android.R.style.Theme_Material_Dialog_Alert)
            .setTitle("Clear Android updater diagnostics?")
            .setMessage("Only the local Android updater diagnostic events will be cleared. The enable choice, update settings, accounts, cookies, downloaded or staged APKs, and browser diagnostics are not changed.")
            .setPositiveButton("Clear") { _, _ ->
                nativeDiagnosticsWritePending=true
                renderNativeDiagnosticsControls()
                AndroidDiagnostics.clearAsync { cleared -> runOnUiThread {
                    nativeDiagnosticsWritePending=false
                    if(isFinishing || isDestroyed) return@runOnUiThread
                    renderNativeDiagnosticsControls()
                    Toast.makeText(this,if(cleared) "Android updater diagnostic events cleared." else "Android updater diagnostic storage could not confirm clearing; check local storage and retry.",Toast.LENGTH_LONG).show()
                    if(nativeDiagnosticsClearButton.visibility==View.VISIBLE && nativeDiagnosticsClearButton.isEnabled)
                        nativeDiagnosticsClearButton.requestFocus()
                    else requestFallbackFocus()
                } }
            }
            .setNegativeButton("Back",null)
            .create()
        dialog.setOnDismissListener { if(nativeDiagnosticsClearButton.isEnabled) nativeDiagnosticsClearButton.requestFocus() }
        dialog.show()
        styleButton(dialog.getButton(AlertDialog.BUTTON_POSITIVE))
        styleButton(dialog.getButton(AlertDialog.BUTTON_NEGATIVE))
    }

    private fun renderInstallPermissionState(message: String? = null) {
        val granted = InstallAuthorizationAccess.granted(this)
        val allowed = granted == true
        val diagnose = InstallAuthorizationAccess.diagnose(this)
        val canHold = InstallAuthorizationAccess.canHoldAuthorization(this)
        installPermissionInfo.text = message ?: when {
            !permissionRouteStorageReady && permissionRouteStorageUnavailable -> "Saved Android install-permission state could not be read. Reopen Updates to retry; checks and release notes remain available."
            !permissionRouteStorageReady -> "Restoring saved Android install-permission state… This does not start a download or install."
            permissionDetours.current?.returned == true -> "Returned from Android install settings. YTArk is rechecking authorization and the same update; it will not install without Android's approval."
            permissionRouteInFlight -> "Android install settings are open. Choose Allow for YTArk or press Back. Nothing is downloaded or installed by this request."
            permissionDetours.current != null -> "An Android install-authorization request is being prepared. No update is downloaded or installed by this request."
            allowed -> "Install authorization is available for YTArk. Opening Updates never starts a download or install."
            // The installed build's own configuration decides this on Android
            // 8+: Android refuses a package that targets below API 26 or does
            // not request the permission, and no settings screen can change
            // that. On API 24–25 the legacy global setting applies instead,
            // and the platform-appropriate explanation says so.
            !canHold -> InstallAuthorizationAccess.explanation(this)
            else -> InstallCapabilityPolicy.explanation(diagnose, android.os.Build.VERSION.SDK_INT) +
                if (granted == false) InstallAuthorizationAccess.appOpNote(this) else ""
        }
        allowInstallsButton.visibility = if (allowed) View.GONE else View.VISIBLE
        allowInstallsButton.isEnabled = permissionRouteStorageReady && permissionDetours.current == null
        allowInstallsButton.contentDescription = if (allowed) "Install authorization already allowed for YTArk" else "Allow YTArk to request Android's install-unknown-apps authorization"
        // When the Allow button disappears on a grant, keep the remote on an
        // enabled, visible action instead of letting focus fall nowhere.
        if (allowed && currentFocus === allowInstallsButton) requestFallbackFocus()
    }

    /** First enabled, visible action in remote order; the interval row is always usable. */
    private fun requestFallbackFocus() {
        val target = listOf(checkButton, primaryButton, cancelButton, detailsButton, currentNotesButton, candidateNotesButton, intervalButton)
            .firstOrNull { it.isEnabled && it.visibility == View.VISIBLE }
            ?: intervalButton
        focusId = target.id
        target.requestFocus()
    }

    private var permissionRouteLoadInFlight=false

    private fun loadPermissionDetourState() {
        if(permissionRouteStorageReady || permissionRouteLoadInFlight) return
        permissionRouteLoadInFlight=true
        PermissionDetourStore.load(applicationContext) { persisted ->
            permissionRouteLoadInFlight=false
            if(isFinishing || isDestroyed) return@load
            if(persisted==null) {
                permissionRouteStorageUnavailable=true
                renderInstallPermissionState()
                return@load
            }
            val current=permissionDetours.snapshot()
            val selected=PermissionDetourSnapshot.mostRecent(persisted,current)
            val restored=PermissionDetourCoordinator(selected)
            val normalized=restored.snapshot()
            permissionDetours=restored
            permissionRouteStorageReady=true
            permissionRouteStorageUnavailable=false
            recoverMissingPermissionRoute=permissionDetours.current==null
            if(normalized!=persisted) PermissionDetourStore.save(applicationContext,normalized)
            render(updates.state)
            renderInstallPermissionState()
            pendingPermissionActivityResult?.let { request ->
                pendingPermissionActivityResult=null
                observePermissionReturn(request,fromActivityResult=true)
                if(request==ENTRY_PERMISSION) finishEntryPermissionReturn()
            }
            if(visible) {
                observePermissionReturn()
                reconcileMissingPermissionRoute(updates.state)
                finishEntryPermissionReturn()
                beginFreshPageEntry()
                installer.stateChanged(updates.state)
            }
        }
    }

    private fun reconcileMissingPermissionRoute(state: UpdateState) {
        if (!permissionRouteStorageReady || !recoverMissingPermissionRoute) return
        if (permissionDetours.current != null) {
            recoverMissingPermissionRoute=false
            return
        }
        if (state.phase == UpdatePhase.AwaitingPermission) {
            recoverMissingPermissionRoute=false
            // Update state is restored separately from the Activity-owned route.
            // If only the state survived process recreation, clear the stale
            // authorization request and keep the validated APK retryable.
            updates.clearPermissionRequest(state.pendingIdentity)
        } else if (state.phase != UpdatePhase.Validating) {
            recoverMissingPermissionRoute=false
        }
    }

    private fun readPermissionDetourSnapshot(saved: Bundle?): PermissionDetourSnapshot? {
        if(saved==null || !saved.containsKey("detour_revision")) return null
        return permissionDetourSnapshot(
            saved.getLong("detour_next_id",1L), saved.getLong("detour_revision",0L),
            saved.getBoolean("detour_active",false), saved.getLong("detour_id",0L),
            saved.getString("detour_owner"), saved.getString("detour_candidate"),
            saved.getBoolean("detour_launched",false), saved.getBoolean("detour_departed",false),
            saved.getBoolean("detour_returned",false), saved.getBoolean("detour_accepted",false),
        )
    }

    private fun permissionDetourSnapshot(
        next: Long, revision: Long, active: Boolean, requestId: Long, ownerName: String?,
        candidate: String?, launched: Boolean, departed: Boolean, returned: Boolean, accepted: Boolean,
    ): PermissionDetourSnapshot {
        if (!active) return PermissionDetourSnapshot(next.coerceAtLeast(1L), null, revision.coerceAtLeast(0L))
        val owner = try { PermissionDetourOwner.valueOf(ownerName ?: "") }
        catch (_: Exception) { return PermissionDetourSnapshot(next.coerceAtLeast(1L), null, revision.coerceAtLeast(0L)) }
        return PermissionDetourSnapshot(
            next.coerceAtLeast(1L),
            PermissionDetour(requestId, owner, candidate?.takeIf { it.isNotEmpty() }, launched, departed, returned, accepted),
            revision.coerceAtLeast(0L),
        )
    }

    private fun persistPermissionDetourState(out: Bundle? = null, completed: ((Boolean) -> Unit)? = null) {
        val snapshot=permissionDetours.snapshot()
        if(permissionRouteStorageReady) PermissionDetourStore.save(applicationContext,snapshot,completed)
        else completed?.invoke(false)
        val route=snapshot.current
        if(out!=null) {
            out.putLong("detour_next_id",snapshot.nextRequestId)
            out.putLong("detour_revision",snapshot.revision)
            out.putBoolean("detour_active",route!=null)
            if(route!=null) {
                out.putLong("detour_id",route.requestId)
                out.putString("detour_owner",route.owner.name)
                out.putString("detour_candidate",route.candidateIdentity)
                out.putBoolean("detour_launched",route.launched)
                out.putBoolean("detour_departed",route.departed)
                out.putBoolean("detour_returned",route.returned)
                out.putBoolean("detour_accepted",route.continuationAccepted)
            }
        }
    }

    internal fun currentPermissionDetour(): PermissionDetour? = permissionDetours.current

    internal fun focusPermissionRetry() {
        focusId = 108
        if (!visible) return
        window?.decorView?.post {
            if (visible && allowInstallsButton.isEnabled && allowInstallsButton.visibility == View.VISIBLE) {
                allowInstallsButton.requestFocus()
            }
        }
    }

    internal fun acceptPermissionContinuation(requestId: Long, candidateIdentity: String): Boolean {
        if (!permissionDetours.acceptContinuation(requestId, candidateIdentity)) return false
        AndroidDiagnostics.record("permission_continuation_queued", "accepted")
        permissionDetours.complete(requestId)
        persistPermissionDetourState()
        return true
    }

    internal fun completePermissionRoute(requestId: Long) {
        if (permissionDetours.complete(requestId)) persistPermissionDetourState()
    }

    internal fun cancelInstallPermissionRoute(requestId: Long, candidateIdentity: String) {
        if (permissionDetours.detachCandidate(requestId, candidateIdentity)) persistPermissionDetourState()
    }

    internal fun reserveInstallPermissionRoute(candidateIdentity: String): PermissionDetourStart {
        if(!permissionRouteStorageReady) return PermissionDetourStart(PermissionDetourStartKind.BLOCKED,null)
        val result = permissionDetours.beginInstall(candidateIdentity)
        persistPermissionDetourState()
        when (result.kind) {
            PermissionDetourStartKind.STARTED -> AndroidDiagnostics.permissionRoute("requested", result.route?.owner, "install")
            PermissionDetourStartKind.JOINED -> AndroidDiagnostics.permissionRoute("joined", result.route?.owner, "install")
            else -> Unit
        }
        return result
    }

    /** Launches only a durably reserved route; a joined entry route never opens a second Settings screen. */
    internal fun launchReservedInstallPermissionRoute(requestId: Long, completed: (String?) -> Unit) {
        val route = permissionDetours.current
        if(!permissionRouteStorageReady || route==null || route.requestId!=requestId) {
            completed(InstallAuthorizationAccess.OPEN_BLOCKED)
            return
        }
        if(route.launched) {
            completed(null)
            return
        }
        if(!visible || isFinishing || !InstallAuthorizationAccess.canHoldAuthorization(this)) {
            permissionDetours.markLaunchFailed(requestId)
            persistPermissionDetourState()
            completed(if(visible) InstallAuthorizationAccess.OPEN_BLOCKED else InstallAuthorizationAccess.OPEN_UNAVAILABLE)
            return
        }
        persistPermissionDetourState { saved ->
            val latest=permissionDetours.current
            if(!saved) {
                permissionDetours.markLaunchFailed(requestId)
                persistPermissionDetourState()
                AndroidDiagnostics.permissionRoute("failed",route.owner,"unavailable")
                completed(InstallAuthorizationAccess.OPEN_STORAGE_UNAVAILABLE)
                return@persistPermissionDetourState
            }
            if(latest?.requestId==requestId && latest.launched) {
                completed(null)
                return@persistPermissionDetourState
            }
            if(!visible || isFinishing || latest?.requestId!=requestId) {
                permissionDetours.markLaunchFailed(requestId)
                persistPermissionDetourState()
                AndroidDiagnostics.permissionRoute("failed",route.owner,"unavailable")
                completed(InstallAuthorizationAccess.OPEN_UNAVAILABLE)
                return@persistPermissionDetourState
            }
            val requestCode = if (route.owner == PermissionDetourOwner.ENTRY) ENTRY_PERMISSION else InstallCoordinator.PERMISSION
            val outcome = InstallAuthorizationAccess.openSettings(this, requestCode)
            if(outcome==null) {
                permissionDetours.markLaunched(requestId)
                persistPermissionDetourState()
                AndroidDiagnostics.permissionRoute("launched",route.owner,"install")
                completed(null)
            } else {
                permissionDetours.markLaunchFailed(requestId)
                persistPermissionDetourState()
                AndroidDiagnostics.permissionRoute("failed",route.owner,
                    if(outcome==InstallAuthorizationAccess.OPEN_UNAVAILABLE) "unavailable" else "blocked")
                completed(outcome)
            }
        }
    }

    /** One automatic authorization route for a deliberate fresh page entry only. */
    private fun beginFreshPageEntry() {
        if (!permissionRouteStorageReady || !freshEntryPending) return
        freshEntryPending = false
        val granted = InstallAuthorizationAccess.granted(this)
        val shouldRequest = InstallAuthorizationAccess.canHoldAuthorization(this) &&
            !installerRouteOwnsSettings() && permissionDetours.current == null &&
            InstallPermissionEntryPolicy.shouldRequestOnEntry(true, granted, permissionEntryAttempted, permissionRouteInFlight)
        permissionEntryAttempted = true
        if (!shouldRequest) { renderInstallPermissionState(); return }
        renderInstallPermissionState()
        window?.decorView?.post {
            if (visible && !isFinishing && !installerRouteOwnsSettings()) launchInstallAuthorizationSettings()
        }
    }

    private fun installerRouteOwnsSettings(): Boolean =
        updates.state.phase == UpdatePhase.AwaitingPermission || updates.state.phase == UpdatePhase.AwaitingInstaller

    private fun allowInstallAuthorization() {
        if(!permissionRouteStorageReady) { renderInstallPermissionState(); return }
        val granted = InstallAuthorizationAccess.granted(this) == true
        if (!InstallPermissionEntryPolicy.shouldOpenFromAction(granted, permissionRouteInFlight)
            || permissionDetours.current != null) {
            renderInstallPermissionState()
            return
        }
        permissionEntryAttempted = true
        launchInstallAuthorizationSettings()
    }

    private fun launchInstallAuthorizationSettings() {
        if(!permissionRouteStorageReady || !visible || permissionRouteInFlight || permissionDetours.current!=null) return
        if(InstallAuthorizationAccess.granted(this)==true) {
            renderInstallPermissionState(); focusId=101; checkButton.requestFocus(); return
        }
        if(!InstallAuthorizationAccess.canHoldAuthorization(this)) {
            renderInstallPermissionState(InstallAuthorizationAccess.explanation(this))
            return
        }
        if(installerRouteOwnsSettings()) { renderInstallPermissionState(); return }
        val start=permissionDetours.beginEntry()
        if(start.kind!=PermissionDetourStartKind.STARTED || start.route==null) return
        val requestId=start.route.requestId
        AndroidDiagnostics.permissionRoute("requested",PermissionDetourOwner.ENTRY,"entry")
        renderInstallPermissionState()
        persistPermissionDetourState { saved ->
            if(!saved) {
                permissionDetours.markLaunchFailed(requestId)
                persistPermissionDetourState()
                AndroidDiagnostics.permissionRoute("failed",PermissionDetourOwner.ENTRY,"unavailable")
                renderInstallPermissionState("YTArk could not save the Android install-authorization request. No Settings screen was opened; select Allow installs to retry.")
                return@persistPermissionDetourState
            }
            if(!visible || isFinishing || permissionDetours.current?.requestId!=requestId) {
                permissionDetours.markLaunchFailed(requestId)
                persistPermissionDetourState()
                return@persistPermissionDetourState
            }
            val outcome=InstallAuthorizationAccess.openSettings(this,ENTRY_PERMISSION)
            if(outcome==null) {
                permissionDetours.markLaunched(requestId)
                persistPermissionDetourState()
                AndroidDiagnostics.permissionRoute("launched",PermissionDetourOwner.ENTRY,"entry")
                return@persistPermissionDetourState
            }
            permissionDetours.markLaunchFailed(requestId)
            persistPermissionDetourState()
            AndroidDiagnostics.permissionRoute("failed",PermissionDetourOwner.ENTRY,
                if(outcome==InstallAuthorizationAccess.OPEN_UNAVAILABLE) "unavailable" else "blocked")
            renderInstallPermissionState(if(outcome==InstallAuthorizationAccess.OPEN_UNAVAILABLE)
                "This Android version has no supported install-authorization screen. Check this TV's Security settings; update checks and release notes remain available."
            else "Android could not open the install-authorization screen. Check this TV's Security settings, then select Allow installs to retry.")
        }
    }

    private fun observePermissionReturn(requestCode: Int? = null, fromActivityResult: Boolean = false) {
        val route = permissionDetours.current ?: return
        if (requestCode != null) {
            val expected = if (route.owner == PermissionDetourOwner.ENTRY) ENTRY_PERMISSION else InstallCoordinator.PERMISSION
            if (requestCode != expected) return
        }
        if (permissionDetours.observeReturn(route.requestId, fromActivityResult)) {
            persistPermissionDetourState()
            AndroidDiagnostics.permissionRoute("returned", route.owner,
                if (InstallAuthorizationAccess.granted(this) == true) "granted" else if (InstallAuthorizationAccess.granted(this) == false) "denied" else "unknown")
        }
    }

    private fun finishEntryPermissionReturn() {
        val route = permissionDetours.current ?: return
        if (route.owner != PermissionDetourOwner.ENTRY || !route.returned) return
        if (route.candidateIdentity != null) {
            installer.stateChanged(updates.state)
            renderInstallPermissionState()
            return
        }
        permissionDetours.complete(route.requestId)
        persistPermissionDetourState()
        val granted = InstallAuthorizationAccess.granted(this)
        val canHold = InstallAuthorizationAccess.canHoldAuthorization(this)
        renderInstallPermissionState(when {
            granted == true -> "Install authorization is now allowed for YTArk. This does not start a download or installation."
            !canHold -> InstallAuthorizationAccess.explanation(this)
            granted == false && android.os.Build.VERSION.SDK_INT in 24..25 ->
                InstallCapabilityPolicy.explanation(InstallAuthorizationAccess.diagnose(this), android.os.Build.VERSION.SDK_INT) + " Select Allow installs to try again."
            granted == false -> "Install authorization is still off. You can check for updates and read notes; select Allow installs to try again."
            else -> "YTArk could not verify install authorization after returning. Checks and release notes remain available; select Allow installs to retry."
        })
        focusId = if (granted == true) 101 else 108
        window?.decorView?.post {
            if (!visible) return@post
            val target = if (granted == true) checkButton else allowInstallsButton
            if (target.isEnabled && target.visibility == View.VISIBLE) target.requestFocus()
        }
    }

    private fun dp(n: Int)=(n*resources.displayMetrics.density).toInt()
    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent); setIntent(intent)
        if (intent?.action != InstallStatusContract.ACTION && permissionDetours.current == null) {
            // A new JNI navigation to Updates is a deliberate new page entry.
            permissionEntryAttempted = false
            freshEntryPending = true
            if (visible) beginFreshPageEntry()
        }
        consumeInstallStatus(intent)
    }
    override fun onResume() {
        super.onResume()
        visible=true
        AndroidDiagnostics.record("page_visible")
        if(!permissionRouteStorageReady) loadPermissionDetourState()
        updates.observe(observer)
        consumeInstallStatus(intent)
        if(permissionRouteStorageReady) {
            observePermissionReturn()
            reconcileMissingPermissionRoute(updates.state)
            finishEntryPermissionReturn()
            beginFreshPageEntry()
        }
        renderInstallPermissionState()
        if(updates.state.phase==UpdatePhase.AwaitingInstaller) window?.decorView?.postDelayed({ if(visible) updates.reconcileInstallerReturn() }, 1200)
        (findViewById<View>(focusId) ?: checkButton).let { if(it.isEnabled && it.visibility==View.VISIBLE) it.requestFocus() else requestFallbackFocus() }
    }
    override fun onPause() {
        // Departure belongs only to the outstanding request, never merely to
        // an AwaitingPermission state or installer status.
        if (permissionDetours.markDeparted()) {
            persistPermissionDetourState()
            AndroidDiagnostics.permissionRoute("departed", permissionDetours.current?.owner, "system-screen")
        }
        visible=false; updates.remove(observer); super.onPause()
    }
    override fun onDestroy() {
        textDialog?.let { dialog ->
            dialog.setOnDismissListener(null)
            dialog.dismiss()
        }
        textDialog=null
        super.onDestroy()
    }
    override fun onSaveInstanceState(out: Bundle) {
        out.putInt("focus",currentFocus?.id ?: focusId)
        out.putBoolean("fresh_entry_pending",freshEntryPending)
        out.putBoolean("permission_entry_attempted",permissionEntryAttempted)
        persistPermissionDetourState(out)
        super.onSaveInstanceState(out)
    }
    override fun onActivityResult(request: Int,result: Int,data: Intent?) {
        super.onActivityResult(request,result,data)
        when (request) {
            ENTRY_PERMISSION, InstallCoordinator.PERMISSION -> {
                if(!permissionRouteStorageReady) {
                    pendingPermissionActivityResult=request
                } else {
                    observePermissionReturn(request, fromActivityResult=true)
                    if(request==ENTRY_PERMISSION) finishEntryPermissionReturn()
                    installer.stateChanged(updates.state)
                }
            }
            InstallCoordinator.INSTALLER -> {
                installer.result(request)
                focusId=103
            }
        }
    }
    private fun consumeInstallStatus(source: Intent?) {
        if(source?.action!=InstallStatusContract.ACTION) return
        val status=source.getIntExtra(android.content.pm.PackageInstaller.EXTRA_STATUS, Int.MIN_VALUE)
        if(status==Int.MIN_VALUE) return
        val message=source.getStringExtra(android.content.pm.PackageInstaller.EXTRA_STATUS_MESSAGE)
        source.action=null
        if(status==android.content.pm.PackageInstaller.STATUS_PENDING_USER_ACTION) {
            @Suppress("DEPRECATION") val confirm=source.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
            updates.noteInstallUi()
            if(confirm!=null && !isFinishing) {
                try { startActivity(confirm) } catch (_: Exception) { updates.externalReturned("Android's installer could not be opened. Select Install update to retry.") }
            } else updates.externalReturned("Android's installer did not provide a confirmation screen. Select Install update to retry.")
            return
        }
        updates.onInstallStatus(status, message)
    }
    private fun render(s: UpdateState) {
        val focused=currentFocus
        val checked=if(s.lastSuccess>0) DateFormat.getDateTimeInstance(DateFormat.SHORT,DateFormat.SHORT).format(Date(s.lastSuccess)) else "Not yet"
        summary.text="Installed: $installed   •   ${UpdatePresentation.latestLabel(s)}: ${UpdatePresentation.latest(s)}\nLast successful check: $checked"
        val statusText=UpdatePresentation.status(s)
        if(status.text.toString()!=statusText) status.text=statusText
        // Download progress repaints the status line every tick; announcing
        // each byte count would flood screen-reader users. Phase-level
        // messages stay polite announcements.
        val liveRegion=if(s.phase==UpdatePhase.Downloading) View.ACCESSIBILITY_LIVE_REGION_NONE else View.ACCESSIBILITY_LIVE_REGION_POLITE
        if(status.accessibilityLiveRegion!=liveRegion) status.accessibilityLiveRegion=liveRegion
        intervalButton.text="Automatically check: "+when(s.hours) { 0 -> "Never"; 3 -> "Every 3 hours"; else -> "Every 1 hour" }
        checkButton.isEnabled=!s.busy
        checkButton.text=when {
            s.phase==UpdatePhase.Checking -> "Checking…"
            s.phase==UpdatePhase.Failed && (s.candidate==null || s.stage=="check") -> "Check again"
            s.phase==UpdatePhase.Idle && s.lastSuccess>0 -> "Check again"
            else -> "Check for updates"
        }
        primaryButton.text=when {
            s.verifiedPath!=null && s.phase==UpdatePhase.Failed -> "Retry install"
            s.verifiedPath!=null -> "Install update"
            s.phase==UpdatePhase.Failed && s.stage!="check" && s.candidate!=null -> "Retry download"
            else -> "Download & install"
        }
        primaryButton.isEnabled=!s.busy && s.candidate!=null && (s.verifiedPath==null || permissionRouteStorageReady)
        primaryButton.contentDescription=when {
            s.candidate==null -> "Download update unavailable. No compatible newer release found."
            s.verifiedPath!=null && !permissionRouteStorageReady -> "Install update is waiting for saved Android permission-route state to load."
            else -> primaryButton.text
        }
        cancelButton.visibility=if(s.phase==UpdatePhase.Downloading) View.VISIBLE else View.GONE
        progress.visibility=if(s.phase in setOf(UpdatePhase.Downloading,UpdatePhase.Validating)) View.VISIBLE else View.GONE
        progress.isIndeterminate=s.phase==UpdatePhase.Validating || (s.phase==UpdatePhase.Downloading && (s.candidate?.size ?: 0L)<=0L)
        progress.progress=if((s.candidate?.size ?: 0)>0) (s.bytes*1000/s.candidate!!.size).toInt() else 0
        val details=UpdatePresentation.technical(s)
        detailsButton.visibility=if(details.isBlank()) View.GONE else View.VISIBLE
        detailsButton.isEnabled=details.isNotBlank()
        candidateNotes.visibility=if(s.candidate!=null) View.VISIBLE else View.GONE
        candidateNotesButton.visibility=candidateNotes.visibility
        candidateNotes.text=s.candidate?.let { "Available ${it.version}\n${UpdatePresentation.releaseChanges(it.notes).first.ifBlank { ReleaseHighlights.summary(it.version) }}" } ?: ""
        // If an action becomes disabled/hidden, keep the remote on a usable control.
        // Ordinary progress renders leave the same view and focus untouched.
        if(focused!=null && (!focused.isEnabled || focused.visibility!=View.VISIBLE)) {
            when {
                focused===cancelButton && primaryButton.isEnabled -> { focusId=primaryButton.id; primaryButton.requestFocus() }
                else -> requestFallbackFocus()
            }
        }
    }

    companion object {
        private const val ENTRY_PERMISSION = 7310
    }
}
