<template>
    <Dialog v-model:open="visibleModal" @update:open="onOpenChange" class="setting-modal">
        <template #default="{ close }">
            <DialogTrigger as-child>
                <Button variant="outline" size="icon" class="rounded-full">
                    <Settings2 />
                </Button>
            </DialogTrigger>
            <DialogContent class="p-0 sm:max-w-5xl max-h-[86dvh] overflow-hidden" :showCloseButton="false"
                @escape-key-down="event => handleClose(null, event)"
                @pointer-down-outside="event => handleClose(null, event)"
                @interact-outside="event => event.preventDefault()">


                <DialogHeader class="px-4 pt-4 sr-only">
                    <DialogTitle>设置</DialogTitle>
                    <DialogDescription>
                        页面设置时间、背景图片。
                    </DialogDescription>
                </DialogHeader>



                <SidebarProvider defaultOpen class="setting-side-bar items-start [--sidebar-width:10rem]!">
                    <Sidebar collapsible="offcanvas">
                        <SidebarHeader class="flex flex-row gap-2 items-center">
                            <Settings2 size="16" />
                            <h1 class="font-bold">设置</h1>
                        </SidebarHeader>
                        <SidebarContent>
                            <SidebarGroup>
                                <SidebarGroupContent>
                                    <SidebarMenu>
                                        <SidebarMenuItem v-for="item in menuList" :key="item.name">
                                            <SidebarMenuButton class="cursor-pointer"
                                                :is-active="item.name === currentMenu" @click="handleClickMenu(item)">
                                                <span class="flex items-center gap-2 ">
                                                    <component v-if="item.icon" :is="item.icon" class="size-4" />
                                                    <span>{{ item.title }}</span>
                                                </span>
                                            </SidebarMenuButton>
                                        </SidebarMenuItem>
                                    </SidebarMenu>
                                </SidebarGroupContent>
                            </SidebarGroup>
                        </SidebarContent>
                    </Sidebar>
                    <SidebarInset>
                        <main class="flex flex-col flex-1">
                            <header class="flex h-12 shrink-0 items-center gap-2">
                                <div class="flex px-4 flex-row items-center gap-2">
                                    <SidebarTrigger class="-ml-1" />
                                    <h2 class="font-bold shrink-0">{{ currentItem.title }}</h2>

                                    <template v-if="currentMenu == 'background'">
                                        <p class="text-sm text-muted-foreground invisible sm:visible">
                                            使用本地文件或远程文件链接，设置内容均保存在本地，不会上传到服务器。</p>
                                    </template>
                                </div>
                            </header>
                            <section class="scroll-fade h-[calc(86dvh-64px-48px)] overflow-y-auto p-4">
                                <template v-if="currentMenu == 'time'">
                                    <TimeSettings :tempConfig="tempConfig" v-on="timerEventHandlers" />
                                </template>
                                <template v-if="currentMenu == 'background'">
                                    <BackgroundSettings :tempConfig="tempConfig" v-on="backgroundEventHandlers" />

                                    <AlertDialog v-model:open="deleteConfirm">

                                        <AlertDialogContent>
                                            <AlertDialogHeader>
                                                <AlertDialogTitle>确定删除吗?</AlertDialogTitle>
                                                <AlertDialogDescription>
                                                    删除当前背景，将无法恢复。是否继续？
                                                </AlertDialogDescription>
                                            </AlertDialogHeader>
                                            <AlertDialogFooter>
                                                <AlertDialogCancel>取消</AlertDialogCancel>
                                                <AlertDialogAction @click="onDelete">确定删除
                                                </AlertDialogAction>
                                            </AlertDialogFooter>
                                        </AlertDialogContent>
                                    </AlertDialog>

                                    <AlertDialog v-model:open="resetConfirm">

                                        <AlertDialogContent>
                                            <AlertDialogHeader>
                                                <AlertDialogTitle>确定恢复默认吗?</AlertDialogTitle>
                                                <AlertDialogDescription>
                                                    恢复默认配置，会覆盖当前的设置
                                                </AlertDialogDescription>
                                            </AlertDialogHeader>
                                            <AlertDialogFooter>
                                                <AlertDialogCancel>取消</AlertDialogCancel>
                                                <AlertDialogAction @click="onReset">确定恢复</AlertDialogAction>
                                            </AlertDialogFooter>
                                        </AlertDialogContent>
                                    </AlertDialog>


                                    <AlertDialog v-model:open="closeConfirm">

                                        <AlertDialogContent>
                                            <AlertDialogHeader>
                                                <AlertDialogTitle>确定关闭吗?</AlertDialogTitle>
                                                <AlertDialogDescription>
                                                    当前有提交任务正在进行
                                                </AlertDialogDescription>
                                            </AlertDialogHeader>
                                            <AlertDialogFooter>
                                                <AlertDialogCancel>取消</AlertDialogCancel>
                                                <AlertDialogAction @click="onConfirmClose(close)">确定关闭
                                                </AlertDialogAction>
                                            </AlertDialogFooter>
                                        </AlertDialogContent>

                                    </AlertDialog>

                                </template>

                                <template v-if="currentMenu == 'setting'">
                                    <GeneralSettings :tempConfig="tempConfig" v-on="generalSettingEventHandlers" />
                                </template>
                            </section>
                            <DialogFooter class="h-16 px-4 items-center flex-row">

                                <Button type="submit" @click="onSubmit" :disabled="posting">
                                    <Spinner v-if="posting" />
                                    保存
                                </Button>


                                <Button variant="outline" @click="handleClose(close)">关闭</Button>


                            </DialogFooter>


                        </main>

                    </SidebarInset>
                </SidebarProvider>
                <Button variant="ghost" @click="handleClose(close)" size="icon-sm"
                    class="absolute right-2 top-2 opacity-70 transition-opacity hover:opacity-100">
                    <X />
                    <span class="sr-only">Close</span>
                </Button>
            </DialogContent>
        </template>
    </Dialog>


</template>

<script setup>
import { Settings2, X } from 'lucide-vue-next';
import { useMenuStore } from '@/stores/menu';
import { useConfigStore } from '@/stores/config'
import { useBackgroundStore } from '@/stores/background'
import { toast } from 'vue-sonner'

const { dayjs, toJSONString, diffByKey } = utils
const configStore = useConfigStore();
const { updateConfig } = configStore
const { config, defaultData: defaultConfig, videoPlay } = storeToRefs(configStore)
const backgroundStore = useBackgroundStore()
const { updateAllBackgrounds, defaultData, getFileURL, addNewBackground, removeBackground, removeBackgrounds } = backgroundStore
const { currentBackgroundId, currentBackground, backgrounds, total } = storeToRefs(backgroundStore)
const menuStore = useMenuStore()
const { setMenu } = menuStore
const { currentItem, currentMenu, menuList } = storeToRefs(menuStore)


let tempConfig = reactive({ timerConfig: {}, backgroundConfigs: [], currentBackground: {} })
const visibleModal = ref(false)
const resetConfirm = ref(false)
const deleteConfirm = ref(false)
const closeConfirm = ref(false)
const posting = ref(false)

onBeforeMount(async () => {

})

onMounted(async () => {
    // console.trace('onMounted');
})


const onOpenChange = async (open) => {
    // console.log('onOpenChange', open)
    if (open) {
        startInitConfig()

    } else {
        endInitConfig()
        if (posting.value) posting.value = false
    }
}

const startInitConfig = () => {
    videoPlay.value = false
    initTempConfig()
}

const endInitConfig = () => {
    resetConfig()
    videoPlay.value = true
}

const resetConfig = () => {
    tempConfig.timerConfig = {}
    tempConfig.currentBackground = {}
    tempConfig.backgroundConfigs = []
}

const initTempConfig = () => {
    // console.trace(config.value);
    Object.assign(tempConfig.timerConfig, { ...config.value })
    Object.assign(tempConfig.backgroundConfigs, [...backgrounds.value])
    updateTempCurrentConfig(currentBackground.value)
}

const updateTempCurrentConfig = (background) => {
    Object.assign(tempConfig.currentBackground, { ...background })
    // console.log(tempConfig.currentBackground);
}


const onSubmit = async () => {
    posting.value = true
    updateTempBackgrounds(true)
    // console.log(tempConfig);

    try {
        const rawBackgrounds = toRaw(backgrounds.value)
        const rawTempBackgrounds = toRaw(tempConfig.backgroundConfigs)

        const skipkeys = ['updateTime']

        const { updated: changedBackgrounds } = diffByKey(
            rawTempBackgrounds,
            rawBackgrounds,
            'id',
            skipkeys,
        )
        // console.log('changedBackgrounds', changedBackgrounds);

        if (changedBackgrounds.length > 0) await updateAllBackgrounds(changedBackgrounds)

        const rawTimerConfig = toRaw(config.value)
        const rawTempTimerConfig = toRaw(tempConfig.timerConfig)
        const { updated: changedConfigs } = diffByKey(
            [rawTempTimerConfig],
            [rawTimerConfig],
            'id',
            skipkeys,
        )
        if (changedConfigs.length > 0) await updateConfig({ ...changedConfigs[0] })

        toast.success('更新成功')
    } catch (error) {
        console.error('更新失败:', error)
        toast.error('更新失败', {
            description: error.message
        })
    } finally {
        posting.value = false
    }
}


const handleClose = (close, e) => {
    if (posting.value) {
        closeConfirm.value = true
        if (e) e.preventDefault()
        return
    }

    close && close()

}

const onConfirmClose = (close) => {
    closeConfirm.value = false
    visibleModal.value = false
    close && close()
}

const onReset = () => {
    tempConfig.timerConfig = { ...defaultConfig }
    updateTempCurrentConfig(defaultData)
    updateTempBackgrounds()
}

const handleFile = (e) => {
    const [file] = e.target.files
    const reader = new FileReader()
    reader.readAsDataURL(file)
    reader.onload = () => {
        tempConfig.currentBackground.filename = file.name
        tempConfig.currentBackground.source = file
        tempConfig.currentBackground.sourcePath = reader.result
    }
}

const handleFilesystem = async (e) => {
    const { handle } = e.detail[0];
    // console.log(handle);
    // selectedFileName.value = handle.name
    tempConfig.currentBackground.filename = handle.name
    tempConfig.currentBackground.source = handle;
    tempConfig.currentBackground.sourcePath = await getFileURL(handle)
    // console.log(tempConfig);
}

const handleUrl = (e) => {
    let value = e.target.value.split('?')[0]
    if (!value) return
    // 如果url是编码过的，则解码
    if (value.includes('%')) {
        value = decodeURI(value)
    }
    tempConfig.currentBackground.filename = value.split('/').pop()
    tempConfig.currentBackground.source = value
    tempConfig.currentBackground.sourcePath = value
    // console.log(tempConfig);
}


const handleMaskValue = (values) => {
    // console.log(values);
    tempConfig.currentBackground.maskFrom = values[0]
    tempConfig.currentBackground.maskTo = values[1]
}

const handleMaskImageValue = (value) => {
    tempConfig.currentBackground.maskImage = value
}

const handleMaskImageStyle = (style) => {
    // console.log(style);
    tempConfig.currentBackground.maskImageStyle = style
}

const handleMaskImagePositionValue = (values) => {
    // console.log(values);
    tempConfig.currentBackground.maskImagePosition = toJSONString(values)
}

const handleVolumeValue = (values) => {
    // console.log(value);
    tempConfig.currentBackground.volume = values[0]
}

const handleOpacityValue = (values) => {
    // console.log(value);
    tempConfig.currentBackground.opacity = values[0]
}

const toggleMute = () => {
    tempConfig.currentBackground.muted = !tempConfig.currentBackground.muted
}


const handleNew = async () => {
    const successId = await addNewBackground()
    if (successId) {
        currentBackgroundId.value = successId
        toast.success('添加新背景成功')
        resetConfig()
        initTempConfig()
    }
}

const onDelete = async () => {
    const success = await removeBackground(currentBackgroundId.value)
    if (success) {
        console.log(success, backgrounds.value);
        currentBackgroundId.value = backgrounds.value[0]?.id

        toast.success('删除当前背景成功')
        resetConfig()
        initTempConfig()
    }
}

const handleClickMenu = (item) => {
    setMenu(item.name)
}


const updateTempBackgrounds = (needUpdate = false) => {
    // 更新临时列表
    const index = tempConfig.backgroundConfigs.findIndex(item => item.id == tempConfig.currentBackground.id)
    tempConfig.backgroundConfigs[index] = { ...tempConfig.currentBackground }
    if (needUpdate) {
        tempConfig.backgroundConfigs[index].updateTime = dayjs().toDate()
    }
    // console.log(index, tempConfig.backgroundConfigs[index]);
}


const changeTempConfig = async (id) => {
    // console.log(id,tempConfig.currentBackground.id);
    if (!id || tempConfig.currentBackground.id == id) return
    // 暂存临时数据，修改后的数据会存储在tempConfig中，如果不保存将作废
    updateTempBackgrounds()
    // 切换当前背景
    currentBackgroundId.value = id
    const item = tempConfig.backgroundConfigs.find(item => item.id == id)
    // 读取新当前背景配置
    updateTempCurrentConfig(item || currentBackground.value)
}

const backgroundEventHandlers = {
    changeTempConfig,
    handleNew,
    handleFile,
    handleFilesystem,
    handleUrl,
    handleMaskValue,
    handleMaskImageValue,
    handleMaskImageStyle,
    handleMaskImagePositionValue,
    handleOpacityValue,
    handleVolumeValue,
    toggleMute,
    handleReset: () => resetConfirm.value = true,
    handleDelete: () => deleteConfirm.value = true,
}

const timerEventHandlers = {
    handleScaleValue: (values) => tempConfig.timerConfig.timeFontSizeScale = values[0],
}


const generalSettingEventHandlers = {
    reloadTempConfig: async () => { resetConfig(); startInitConfig(); visibleModal.value = false },
}
</script>

<style scoped></style>