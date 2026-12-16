package ai.nodemode.formblocks

import android.app.Application

class FormblocksApp : Application() {
    val engine: Engine by lazy { Engine(this) }
}
